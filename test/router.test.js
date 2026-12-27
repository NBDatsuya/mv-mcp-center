import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { gateway } from '../src/gateway.js'
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js'

function change(origin, mode, pins = [], source = origin) {
  return fetch(origin + '/api/exposure', {
    method: 'POST',
    headers: { origin: source, 'x-mv-mcp-center': 'local' },
    body: JSON.stringify({ mode, pins }),
  })
}

test('global settings survive restart without rewriting registrations', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'mv-mode-'))
  const file = join(dir, 'servers.json')
  await writeFile(file, '{"servers":{}}')
  let app = await gateway(file)
  t.after(async () => {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  const settings = { mode: 'hybrid', pins: ['clock__now'] }
  assert.equal((await change(app.origin, settings.mode, settings.pins)).status, 200)
  await app.close()
  app = await gateway(file)
  const snapshot = await (await fetch(app.origin + '/api/state')).json()
  assert.deepEqual(snapshot.exposure, settings)
  assert.equal(snapshot.exposedCount, 3)
})

test('saving exposure preserves an active call and changes subsequent discovery and calls',
  { timeout: 15000 }, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'mv-exposure-'))
    const file = join(dir, 'servers.json')
    const clock = { command: process.execPath, args: [resolve('examples/clock.js')] }
    await writeFile(file, JSON.stringify({ servers: { clock } }))
    const app = await gateway(file)
    const caller = new Client({ name: 'busy-client', version: '1' })
    const observer = new Client({ name: 'observing-client', version: '1' })
    const started = Promise.withResolvers()
    const finish = Promise.withResolvers()
    t.after(async () => {
      finish.resolve()
      await Promise.all([caller.close(), observer.close()])
      await app.close()
      await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    })
    const url = new URL(app.origin + '/mcp')
    await Promise.all([caller, observer].map((c) => c.connect(new StreamableHTTPClientTransport(url))))
    const state = async () => (await fetch(app.origin + '/api/state')).json()
    const name = 'clock__now'
    assert.equal((await change(app.origin, 'hybrid', [name])).status, 200)
    const entry = app.catalog.entries.get('clock')
    const invoke = entry.client.callTool.bind(entry.client)
    // Hold the upstream response until a second client has observed the saved settings.
    entry.client.callTool = async (request) => {
      const response = await invoke(request)
      started.resolve()
      await finish.promise
      return response
    }
    const pending = caller.callTool({ name })
    await started.promise
    assert.equal((await state()).servers[0].calls, 1)
    assert.equal((await change(app.origin, 'router')).status, 200)
    const snapshot = await state()
    assert.deepEqual(snapshot.exposure, { mode: 'router', pins: [] })
    assert.equal(snapshot.version, caller.getServerVersion().version)
    assert.equal(snapshot.servers[0].calls, 1)
    assert.equal((await observer.listTools()).tools.some((tool) => tool.name === name), false)
    assert.equal((await observer.callTool({ name })).isError, true)
    finish.resolve()
    assert.ok((await pending).content[0].text)
    assert.equal((await state()).servers[0].calls, 0)
    assert.equal(app.catalog.entries.get('clock'), entry)
  })

test('stable router, hot updates, policy and hybrid isolation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'router-'))
  const file = join(dir, 'servers.json')
  const clock = {
    command: process.execPath,
    args: [resolve('examples/clock.js')],
    description: 'time',
  }
  const save = (servers) => writeFile(file, JSON.stringify({ servers }))
  await save({ clock })
  const app = await gateway(file)
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()))
    await app.close()
    await rm(dir, { recursive: true, force: true, maxRetries: 6 })
  })
  async function connect(path) {
    const c = new Client({ name: 'router-test', version: '1' })
    clients.push(c)
    await c.connect(
      new StreamableHTTPClientTransport(new URL(app.origin + path)),
    )
    return c
  }
  const r = await connect('/mcp/router'),
    h = await connect('/mcp/hybrid/clock__now'),
    n = await connect('/mcp')
  const names = async (c) =>
    (await c.listTools()).tools.map((t) => t.name).sort()
  const fixed = ['call_tool', 'list_servers', 'list_tools']
  assert.deepEqual(await names(r), fixed)
  assert.deepEqual(await names(h), [...fixed, 'clock__now'].sort())
  assert.deepEqual(await names(n), fixed)
  assert.equal((await change(app.origin, 'native', [], 'https://example.org')).status, 403)
  assert.equal((await change(app.origin, 'hybrid', ['bad'])).status, 400)
  assert.ok((await n.callTool({ name: 'clock__now', arguments: {} })).isError)
  const changed = Promise.withResolvers()
  n.setNotificationHandler(ToolListChangedNotificationSchema, async () => changed.resolve())
  assert.equal((await change(app.origin, 'hybrid', ['clock__now'])).status, 200)
  await Promise.race([changed.promise, new Promise((_, reject) =>
    setTimeout(() => reject(Error('missing list change notification')), 5000).unref())])
  assert.deepEqual(await names(n), await names(h))
  assert.ok(!(await n.callTool({ name: 'clock__now', arguments: {} })).isError)
  assert.equal((await (await fetch(app.origin + '/api/state')).json()).exposedCount, 4)
  assert.equal((await change(app.origin, 'native')).status, 200)
  assert.deepEqual(await names(r), fixed)
  assert.deepEqual(await names(n), ['clock__format', 'clock__now'])
  const call = (name, args = {}, c = r) => c.callTool({ name, arguments: args })
  assert.equal(
    (await call('list_servers')).structuredContent.servers[0].tools,
    2,
  )
  assert.equal(
    (await call('list_tools', { server_name: 'clock', keyword: 'FORm' }))
      .structuredContent.tools[0].server_service,
    'format',
  )
  const list = async (options = {}, client = r) =>
    (await call('list_tools', { server_name: 'clock', ...options }, client)).structuredContent
  const full = await list()
  assert.deepEqual(Object.keys(full).sort(), ['server_name', 'tools'])
  assert.ok(full.tools.every((tool) => tool.inputSchema && tool.annotations))
  assert.deepEqual((await list({ keyword: 'F?r*' })).tools, [])
  assert.deepEqual((await list({ keyword: 'F?r*', glob: true, summary: true }, h)).tools,
    [{ server_service: 'format', requiredArgs: 1, optionalArgs: 1 }])
  assert.deepEqual((await list({ keyword: '*utc*', glob: true, summary: true })).tools,
    [{ server_service: 'now', requiredArgs: 0, optionalArgs: 0 }])
  assert.equal((await list({ keyword: '  ', glob: true })).error, 'INVALID_PARAMS')
  assert.equal((await list({ keyword: '?'.repeat(257), glob: true })).error, 'INVALID_PARAMS')
  const query = { summary: true, limit: 1, keyword: '*', glob: true }
  const first = await list(query)
  assert.equal(first.totalTools, 2)
  assert.equal(first.hasMore, true)
  assert.equal(first.tools.length, 1)
  const next = { ...query, cursor: first.nextCursor }
  const last = await list(next, h)
  assert.equal(last.hasMore, false)
  assert.equal(last.nextCursor, undefined)
  assert.deepEqual([...first.tools, ...last.tools], (await list({ summary: true })).tools)
  const filtered = await list({ keyword: 'form', limit: 1 })
  assert.equal(filtered.totalTools, 1)
  assert.ok(filtered.tools[0].inputSchema.properties.iso)
  assert.equal((await list({ keyword: 'missing', limit: 1 })).totalTools, 0)
  for (const change of [{ cursor: 'bad' }, { keyword: '?*' }, { summary: false }])
    assert.equal((await list({ ...next, ...change })).error, 'INVALID_CURSOR')
  for (const limit of [0, 1.5, 5001, undefined])
    assert.equal((await list({ ...next, limit })).error, 'INVALID_PARAMS')
  const target = { server_name: 'clock', server_service: 'format' }
  const bad = await call('call_tool', { ...target, params: {} })
  assert.equal(bad.structuredContent.error, 'INVALID_PARAMS')
  assert.ok(bad.structuredContent.current_schema.properties.iso)
  const valid = await call('call_tool', {
    ...target,
    params: { iso: '2026-01-01T00:00:00Z' },
  })
  assert.ok(valid.content[0].text)
  assert.ok(!valid.isError)
  assert.ok((await call('clock__now')).isError)
  assert.ok((await call('clock__format', {}, h)).isError)
  assert.ok((await call('clock__now', {}, h)).content[0].text)
  const reload = async (id) =>
    assert.equal(
      (
        await fetch(app.origin + '/api/reload/' + id, {
          method: 'POST',
          headers: { origin: app.origin, 'x-mv-mcp-center': 'local' },
        })
      ).status,
      200,
    )
  // Reuse the same client after changing a required argument in the upstream.
  const source = await import('node:fs/promises').then((fs) =>
    fs.readFile('examples/clock.js', 'utf8'),
  )
  const updated = source.replace(
    /iso:\s*z\.string\(\)/,
    'extra:z.string(),iso:z.string()',
  )
  const newSpec = {
    ...clock,
    cwd: resolve('.'),
    args: ['--input-type=module', '-e', updated],
  }
  await save({ clock: newSpec })
  await reload('clock')
  assert.equal((await list(next)).error, 'INVALID_CURSOR')
  const stale = await call('call_tool', {
    ...target,
    params: { iso: '2026-01-01T00:00:00Z' },
  })
  assert.equal(stale.isError, true)
  assert.equal(stale.structuredContent.error, 'INVALID_PARAMS')
  assert.ok(stale.structuredContent.current_schema.required.includes('extra'))
  const fresh = await call('call_tool', {
    ...target,
    params: { iso: '2026-01-01T00:00:00Z', extra: 'ok' },
  })
  assert.ok(!fresh.isError)
  await save({ clock: { ...clock, allowedTools: ['format'] }, extra: clock })
  await reload('clock')
  await reload('extra')
  assert.equal((await list({ ...next, server_name: 'extra' })).error, 'INVALID_CURSOR')
  assert.deepEqual(await names(r), fixed)
  assert.deepEqual(await names(h), fixed)
  assert.ok(!(await names(n)).includes('clock__now'))
  assert.deepEqual((await list({ keyword: '*', glob: true, summary: true })).tools
    .map((tool) => tool.server_service), ['format'])
  assert.equal(
    (
      await call('call_tool', {
        server_name: 'clock',
        server_service: 'now',
        params: {},
      })
    ).structuredContent.error,
    'UNKNOWN_SERVICE',
  )
  assert.equal((await call('list_servers')).structuredContent.servers.length, 2)
  assert.ok(
    (
      await call('call_tool', {
        server_name: 'extra',
        server_service: 'now',
        params: {},
      })
    ).content[0].text,
  )
})
