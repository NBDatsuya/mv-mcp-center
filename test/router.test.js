import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { gateway } from '../src/gateway.js'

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
  assert.deepEqual(await names(r), fixed)
  assert.deepEqual(await names(h), fixed)
  assert.ok(!(await names(n)).includes('clock__now'))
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
