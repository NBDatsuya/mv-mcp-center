import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { compareTools } from './tool-changes.js'
import { resolve } from 'node:path'
import { z } from 'zod'

import { BackendStdioSupervisor, TagQueryParser } from '#one-mcp'
import metadata from '#package' with { type: 'json' }

const policy = {
  tags: z.array(z.string().min(1)).default([]),
  description: z.string().optional(),
  allowedTools: z.array(z.string()).optional(),
}
const config = z.union([
  z.strictObject({
    ...policy,
    restartOnExit: z.boolean().default(false),
    maxRestarts: z.number().int().min(1).max(100).default(5),
    restartDelay: z.number().int().min(50).max(60000).default(1000),
    command: z.string().min(1),
    args: z.array(z.string()).default([]),
    cwd: z.string().optional(),
  }),
  z.strictObject({
    ...policy,
    url: z
      .url()
      .refine((s) => ['https:', 'http:'].includes(new URL(s).protocol)),
  }),
])
export const parse = (raw) =>
  z
    .strictObject({
      watchConfig: z.boolean().default(false),
      presets: z
        .record(
          z.string().regex(/^[a-z][a-z0-9-]{0,30}$/),
          z
            .string()
            .min(1)
            .max(512)
            .transform((raw) => TagQueryParser.advancedQueryToJSON(raw)),
        )
        .default({}),
      servers: z.record(z.string().regex(/^[a-z][a-z0-9-]{0,30}$/), config),
    })
    .parse(raw)

export class Catalog {
  entries = new Map()
  busy = new Map()
  draining = new Set()
  onChange = () => {}
  constructor(root) {
    this.root = root
  }
  list() {
    return [...this.entries.values()].flatMap((e) => (e.online ? e.tools : []))
  }
  /** Include calls retained by earlier swaps and removals. */
  get activeCalls() {
    let count = 0
    for (const entry of this.entries.values()) count += entry.calls
    for (const entry of this.draining) count += entry.calls
    return count
  }
  retire(entry) {
    if (!entry) return
    if (entry.calls) {
      this.draining.add(entry)
      return
    }
    this.draining.delete(entry)
    return entry.client.close().catch(() => {})
  }
  view() {
    const previous = new Map()
    for (const entry of this.draining)
      previous.set(entry.id, (previous.get(entry.id) ?? 0) + entry.calls)
    return [...this.entries].map(([id, e]) => ({
      id,
      transport: e.transport,
      tags: e.tags,
      supervision: e.supervisor?.snapshot().state,
      attempts: e.supervisor?.snapshot().attempt,
      tools: e.tools,
      online: e.online,
      updated: e.updated,
      delta: e.delta,
      parameterChanges: e.parameterChanges,
      revision: e.revision,
      serverVersion: e.serverVersion,
      previousCalls: previous.get(id) ?? 0,
      calls: e.calls,
    }))
  }
  async reload(id, spec, signal, recovering, beforePublish) {
    if (this.busy.has(id)) throw Error('服务正在刷新')
    const progress = { phase: 'connecting', pages: 0 }
    this.busy.set(id, progress)
    const old = this.entries.get(id)
    const client = new Client({
      name: 'mv-mcp-center',
      title: 'Minimum Viable MCP Center',
      version: metadata.version,
    })
    const next = {
      id,
      client,
      tags: spec.tags,
      transport: spec.url ? 'HTTP' : 'stdio',
      calls: 0,
      online: true,
    }
    client.onclose = () => {
      next.online = false
      if (this.entries.get(id) === next) {
        this.onChange()
        next.supervisor?.handleUnexpectedExit({ code: null, signal: null })
      }
    }
    try {
      const transport = spec.url
        ? new StreamableHTTPClientTransport(new URL(spec.url))
        : new StdioClientTransport({
            command: spec.command,
            args: spec.args,
            cwd: resolve(this.root, spec.cwd ?? '.'),
            stderr: 'ignore',
          })
      await client.connect(transport, { timeout: 15000, signal })
      progress.phase = 'discovering'
      const version = client.getServerVersion()?.version
      if (version && /^[a-zA-Z0-9._+-]{1,64}$/.test(version)) next.serverVersion = version
      const tools = [],
        names = new Set()
      let cursor
      do {
        signal?.throwIfAborted()
        const page = await client.listTools(
          { cursor },
          { timeout: 10000, signal },
        )
        progress.pages++
        for (const tool of page.tools) {
          if (spec.allowedTools && !spec.allowedTools.includes(tool.name))
            continue
          const name = id + '__' + tool.name
          if (names.has(name) || !/^[a-zA-Z0-9_.-]{1,64}$/.test(name))
            throw Error('工具名称重复或超出限制')
          names.add(name)
          tools.push({ ...tool, name })
        }
        cursor = page.nextCursor
      } while (cursor)
      signal?.throwIfAborted()
      if (!next.online) throw Error('服务已断开')
      progress.phase = 'publishing'
      Object.assign(next, {
        tools,
        revision: (old?.revision ?? 0) + 1,
        ...compareTools(old?.tools, tools),
      })
      if (spec.restartOnExit) {
        const supervisor =
          recovering ??
          new BackendStdioSupervisor({
            backendId: id,
            policy: spec,
            initialPid: transport.pid,
            recover: async (abort) => {
              await this.reload(
                id,
                spec,
                AbortSignal.any([abort, AbortSignal.timeout(15000)]),
                supervisor,
              )
              return { pid: this.entries.get(id)?.pid }
            },
          })
        next.supervisor = supervisor
        next.pid = transport.pid
      }
      // A new registration must be durable before any session can discover it.
      signal?.throwIfAborted()
      if (beforePublish) await beforePublish()
      next.updated = Date.now()
      this.entries.set(id, next)
      progress.phase = 'cleanup'
      const closing = this.retire(old)
      this.onChange(id, spec)
      if (old?.supervisor && !recovering) await old.supervisor.stop().catch(() => {})
      await closing
      return next.delta
    } catch (error) {
      if (this.entries.get(id) === next) return next.delta
      await client.close().catch(() => {})
      throw error
    } finally {
      this.busy.delete(id)
    }
  }
  async call({ name, arguments: args }) {
    const id = name.split('__')[0]
    const entry = this.entries.get(id)
    if (!entry?.online || !entry.tools.some((t) => t.name === name))
      throw Error('工具不可用')
    entry.calls++
    try {
      return await entry.client.callTool({
        name: name.slice(id.length + 2),
        arguments: args ?? {},
      })
    } finally {
      entry.calls--
      if (!entry.calls && this.draining.has(entry)) await this.retire(entry)
    }
  }
  async remove(id) {
    const entry = this.entries.get(id)
    this.entries.delete(id)
    const closing = this.retire(entry)
    await entry?.supervisor?.stop()
    await closing
    this.onChange()
  }
  async close() {
    await Promise.all([...this.entries.keys()].map((id) => this.remove(id)))
  }
}
