import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import express from 'express'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { gateway } from '../src/gateway.js'
import { compareTools } from '../src/tool-changes.js'

const iso = '2026-01-01T00:00:00Z'
const first = {
  type: 'object',
  properties: { iso: { type: 'string' } },
  required: ['iso'],
}
const latest = {
  type: 'object',
  properties: { ...first.properties, extra: { type: 'string', minLength: 1, description: 'marker' } },
  required: ['iso', 'extra'],
  additionalProperties: false,
}
const tool = (name, inputSchema = { type: 'object' }) => ({ name, inputSchema })
const invoke = (client, method = 'format', params = { iso }) => client.callTool({
  name: 'call_tool',
  arguments: { server_name: 'clock', server_service: method, params },
})
const marker = async (...args) => (await invoke(...args)).content[0].text
const list = async (client) => (await client.callTool({
  name: 'list_tools', arguments: { server_name: 'clock' },
})).structuredContent.tools

/** Give each version its own endpoint so a stale connection cannot return a new marker. */
async function setup(t, options) {
  const dir = await mkdtemp(join(tmpdir(), 'mv-reload-'))
  const file = join(dir, 'fixture.json')
  const upstream = express()
  const slow = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const secondPage = Promise.withResolvers()
  const release = Promise.withResolvers()
  const returned = Promise.withResolvers()
  const calls = []
  upstream.post('/:version', express.json(), async (req, res) => {
    const scenario = req.params.version
    const version = scenario === 'v1' ? 'v1' : 'v2'
    if (scenario === 'init') return res.sendStatus(503)
    if (scenario === 'drop' && req.body.params?.cursor) return res.destroy()
    const server = new Server({ name: 'clock', version }, { capabilities: { tools: {} } })
    server.setRequestHandler(ListToolsRequestSchema, async ({ params }) => {
      if (version === 'v1') return { tools: [tool('format', first), tool('old')] }
      if (!params?.cursor) return { tools: [tool('now'), tool('hidden')], nextCursor: '2' }
      if (scenario === 'error') throw Error('second page unavailable')
      if (scenario === 'duplicate') return { tools: [tool('now')] }
      if (scenario === 'long') return { tools: [tool('x'.repeat(59))] }
      if (scenario === 'paused') {
        secondPage.resolve()
        await release.promise
        returned.resolve()
      }
      return { tools: [tool('format', latest)] }
    })
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      calls.push([version, params.name])
      if (params.arguments?.iso === 'slow') {
        slow.resolve()
        await finish.promise
      }
      return { content: [{ type: 'text', text: version }] }
    })
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.once('close', () => void server.close())
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  })
  upstream.get('/:version', (_req, res) => res.sendStatus(405))
  const http = upstream.listen(0, '127.0.0.1')
  await once(http, 'listening')
  const url = 'http://127.0.0.1:' + http.address().port + '/'
  const save = (version) => writeFile(file, JSON.stringify({ servers: {
    clock: { url: url + version, allowedTools: ['format', 'old', 'now', 'x'.repeat(59)] },
    other: { url: url + 'v1' },
  } }))
  let app
  const clients = []
  t.after(async () => {
    finish.resolve()
    release.resolve()
    await Promise.all(clients.map((client) => client.close()))
    await app?.close()
    http.close()
    http.closeAllConnections()
    await rm(dir, { recursive: true, force: true })
  })
  await save('v1')
  app = await gateway(file, 0, options)
  for (const name of ['A', 'B']) {
    const client = new Client({ name, version: '1' })
    clients.push(client)
    await client.connect(new StreamableHTTPClientTransport(new URL(app.origin + '/mcp')))
    assert.equal(await marker(client), 'v1')
  }
  const reload = async (version) => {
    await save(version)
    return fetch(app.origin + '/api/reload/clock', {
      method: 'POST', headers: { origin: app.origin, 'x-mv-mcp-center': 'local' },
    })
  }
  const state = async () => (await (await fetch(app.origin + '/api/state')).json())
  const current = () => app.catalog.entries.get('clock')
  return { app, current, state, reload, clients, calls, slow, finish, secondPage, release, returned }
}

test('UC-1: the same session gets the complete new schema without forwarding invalid input',
  { timeout: 10000 }, async (t) => {
    const { clients: [a], calls, reload, state } = await setup(t)
    const original = await a.listTools()
    assert.equal((await reload('v2')).status, 200)
    const before = calls.length
    const failed = await invoke(a)
    assert.equal(failed.isError, true)
    const detail = failed.structuredContent
    assert.deepEqual(JSON.parse(failed.content[0].text), detail)
    assert.equal(detail.error, 'INVALID_PARAMS')
    assert.equal(detail.server_name, 'clock')
    assert.equal(detail.server_service, 'format')
    assert.match(detail.message, /extra/)
    assert.deepEqual(detail.current_schema, latest)
    assert.equal(calls.length, before)
    assert.equal(await marker(a, 'format', { iso, extra: 'ok' }), 'v2')
    assert.deepEqual(calls.slice(before), [['v2', 'format']])
    assert.deepEqual(await a.listTools(), original)
    assert.equal((await state()).discovery.initialized, 2)
  })

test('UC-2: two sessions see a single publication after all pages and drain the v1 call',
  { timeout: 15000 }, async (t) => {
    const { app, clients: [a, b], current, state, reload, slow, finish, secondPage, release } = await setup(t)
    const old = current()
    const other = app.catalog.entries.get('other')
    const otherTools = structuredClone(other.tools)
    const pending = marker(b, 'format', { iso: 'slow' })
    await slow.promise
    const loading = reload('paused')
    await secondPage.promise
    const during = (await state()).servers[0]
    assert.equal(during.serverVersion, 'v1')
    assert.equal(during.calls, 1)
    assert.deepEqual(during.progress, { phase: 'discovering', pages: 1 })
    assert.equal(current(), old)
    assert.deepEqual((await list(a)).map((tool) => tool.server_service), ['format', 'old'])
    assert.equal((await invoke(a, 'now', {})).structuredContent.error, 'UNKNOWN_SERVICE')
    assert.equal(await marker(a), 'v1')
    release.resolve()
    assert.deepEqual(await (await loading).json(), {
      added: ['clock__now'], removed: ['clock__old'], changed: ['clock__format'],
    })
    const published = await state()
    const clock = published.servers[0]
    assert.equal(clock.revision, 2)
    assert.equal(clock.serverVersion, 'v2')
    assert.equal(clock.previousCalls, 1)
    assert.equal(published.activeCalls, 1)
    assert.deepEqual(clock.parameterChanges.clock__format.changes, [
      { name: 'extra', change: 'added', required: true, wasRequired: false },
    ])
    assert.equal(old.online, true)
    assert.deepEqual((await list(a)).map((tool) => tool.server_service), ['now', 'format'])
    assert.equal(await marker(a, 'now', {}), 'v2')
    assert.equal((await invoke(a, 'old', {})).structuredContent.error, 'UNKNOWN_SERVICE')
    assert.equal(app.catalog.entries.get('other'), other)
    assert.deepEqual(other.tools, otherTools)
    assert.equal(other.online, true)
    assert.equal((await reload('v2')).status, 200)
    assert.equal((await state()).servers[0].previousCalls, 1)
    assert.equal(old.online, true)
    finish.resolve()
    assert.equal(await pending, 'v1')
    assert.equal(old.online, false)
    const after = await state()
    assert.equal(after.servers[0].previousCalls, 0)
    assert.equal(after.activeCalls, 0)
    assert.equal(after.discovery.initialized, 2)
  })

test('UC-3: rejected candidates and late pages preserve both clients and the exact original connection',
  { timeout: 20000 }, async (t) => {
    const { clients, current, reload, state, secondPage, release, returned } = await setup(t, { reloadTimeoutMs: 1000 })
    const old = current()
    for (const fault of ['init', 'error', 'drop', 'duplicate', 'long', 'paused']) {
      const response = await reload(fault)
      assert.equal(response.status, 400, fault)
      if (fault === 'paused') {
        await secondPage.promise
        release.resolve()
        await returned.promise
      }
      const clock = (await state()).servers[0]
      assert.equal(clock.failed, true, fault)
      assert.equal(clock.revision, 1)
      assert.equal(clock.serverVersion, 'v1')
      assert.equal(clock.progress, undefined)
      assert.equal(current(), old, fault)
      for (const client of clients) assert.equal(await marker(client), 'v1', fault)
    }
    assert.equal((await reload('v2')).status, 200)
    assert.equal((await state()).servers[0].failed, false)
    for (const client of clients) assert.equal(await marker(client, 'now', {}), 'v2')
    assert.equal((await state()).discovery.initialized, 2)
  })

test('a cleanup crossing the deadline cannot turn a published swap into a failed reload',
  { timeout: 25000 }, async (t) => {
    const { app, current, reload, state, clients: [a] } = await setup(t, { reloadTimeoutMs: 1000 })
    const old = current()
    let deadline
    const load = app.catalog.reload.bind(app.catalog)
    t.mock.method(app.catalog, 'reload', (id, spec, signal) => {
      deadline = signal
      return load(id, spec, signal)
    })
    const close = old.client.close.bind(old.client)
    t.mock.method(old.client, 'close', async () => {
      if (!deadline.aborted) await once(deadline, 'abort')
      await close()
    })
    const response = await reload('v2')
    assert.equal(deadline.aborted, true)
    assert.notEqual(current(), old)
    assert.equal(await marker(a, 'now', {}), 'v2')
    assert.equal(response.status, 200)
    assert.equal((await state()).servers[0].failed, false)
  })

test('parameter changes distinguish type, requiredness, removal and top-level constraints', () => {
  const { parameterChanges } = compareTools([tool('clock__format', latest)], [tool('clock__format', {
    type: 'object', properties: { iso: { type: 'number' } },
  })])
  assert.deepEqual(parameterChanges.clock__format, {
    changes: [
      { name: 'iso', change: 'changed', required: false, wasRequired: true },
      { name: 'extra', change: 'removed', required: false, wasRequired: true },
    ],
    rulesChanged: true,
  })
})
