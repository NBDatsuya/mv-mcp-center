import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { isDeepStrictEqual } from 'node:util'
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

function retire(entry) {
  if (!entry) return
  entry.retired = true
  if (!entry.calls) return entry.client.close().catch(() => {})
}

export class Catalog {
  entries = new Map()
  busy = new Set()
  onChange = () => {}
  constructor(root) {
    this.root = root
  }
  list() {
    return [...this.entries.values()].flatMap((e) => (e.online ? e.tools : []))
  }
  view() {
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
      calls: e.calls,
    }))
  }
  async reload(id, spec, signal, recovering, beforePublish) {
    if (this.busy.has(id)) throw Error('服务正在刷新')
    this.busy.add(id)
    const old = this.entries.get(id)
    const client = new Client({
      name: 'mv-mcp-center',
      title: 'Minimum Viable MCP Center',
      version: metadata.version,
    })
    const next = {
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
      const tools = [],
        names = new Set()
      let cursor
      do {
        signal?.throwIfAborted()
        const page = await client.listTools(
          { cursor },
          { timeout: 10000, signal },
        )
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
      const prior = new Map(old?.tools.map((t) => [t.name, t]))
      const added = [],
        changed = []
      for (const t of tools) {
        if (!prior.has(t.name)) added.push(t.name)
        else if (!isDeepStrictEqual(prior.get(t.name), t)) changed.push(t.name)
        prior.delete(t.name)
      }
      Object.assign(next, {
        tools,
        updated: Date.now(),
        delta: { added, changed, removed: [...prior.keys()] },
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
      if (beforePublish) await beforePublish()
      this.entries.set(id, next)
      this.onChange(id, spec)
      if (old?.supervisor && !recovering) await old.supervisor.stop()
      await retire(old)
      return next.delta
    } catch (error) {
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
      if (entry.retired && !entry.calls) await retire(entry)
    }
  }
  async remove(id) {
    const entry = this.entries.get(id)
    this.entries.delete(id)
    await entry?.supervisor?.stop()
    await retire(entry)
    this.onChange()
  }
  async close() {
    await Promise.all([...this.entries.keys()].map((id) => this.remove(id)))
  }
}
