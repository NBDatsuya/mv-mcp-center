import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { gateway } from '../src/gateway.js'

const clock = {
  command: process.execPath,
  args: [resolve('examples/clock.js')],
  tags: ['local', 'readonly'],
}
async function until(check) {
  for (let i = 0; i < 120; i++) {
    if (await check()) return
    await sleep(50)
  }
  assert.fail('Timed out: ' + check)
}
async function fixture(t, config) {
  const dir = await mkdtemp(join(tmpdir(), 'mv-upstream-'))
  const file = join(dir, 'servers.json')
  const save = (data = config) => writeFile(file, JSON.stringify(data))
  await save()
  const app = await gateway(file)
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()))
    await app.close()
    await rm(dir, { recursive: true, force: true, maxRetries: 6 })
  })
  async function connect(path) {
    const c = new Client({ name: 'fixture', version: '1' })
    clients.push(c)
    await c.connect(
      new StreamableHTTPClientTransport(new URL(app.origin + path)),
    )
    return c
  }
  return {
    origin: app.origin,
    save,
    connect,
    catalog: app.catalog,
    state: async () => (await fetch(app.origin + '/api/state')).json(),
  }
}
test('preset applies to discovery and calls across live config changes', async (t) => {
  const config = {
    watchConfig: true,
    presets: { demo: 'local and readonly' },
    servers: { clock, other: { ...clock, tags: ['local'] } },
  }
  const { save, connect, state, catalog, origin } = await fixture(t, config)
  const n = await connect('/mcp?preset=demo')
  const r = await connect('/mcp/router?preset=demo')
  const h = await connect('/mcp/hybrid/other__now?preset=demo')
  const names = async (c) =>
    (await c.listTools()).tools.map((x) => x.name).sort()
  await assert.rejects(connect('/mcp?preset=missing'))
  assert.deepEqual(await names(n), await names(r))
  assert.equal((await fetch(origin + '/api/exposure', {
    method: 'POST',
    headers: { origin, 'x-mv-mcp-center': 'local' },
    body: JSON.stringify({ mode: 'native', pins: [] }),
  })).status, 200)
  assert.deepEqual(await names(n), ['clock__format', 'clock__now'])
  assert.ok(!(await names(h)).includes('other__now'))
  assert.equal(
    (await r.callTool({ name: 'list_servers', arguments: {} }))
      .structuredContent.servers.length,
    1,
  )
  assert.equal(
    (
      await r.callTool({
        name: 'call_tool',
        arguments: { server_name: 'other', server_service: 'now', params: {} },
      })
    ).isError,
    true,
  )
  assert.equal(
    (await n.callTool({ name: 'other__now', arguments: {} })).isError,
    true,
  )
  const old = catalog.entries.get('clock')
  await save({ servers: 42 })
  await until(async () => (await state()).configError)
  assert.equal(catalog.entries.get('clock'), old)
  await save({
    ...config,
    servers: {
      ...config.servers,
      clock: { ...clock, args: ['-e', 'process.exit(1)'] },
    },
  })
  await until(async () => !(await state()).configError)
  assert.equal(catalog.entries.get('clock'), old)
  assert.equal(
    (await state()).servers.find((s) => s.id === 'clock').failed,
    true,
  )
  assert.ok(!(await n.callTool({ name: 'clock__now', arguments: {} })).isError)
  config.presets.demo = 'local'
  await save()
  await until(async () => (await names(h)).includes('other__now'))
  delete config.servers.other
  await save()
  await until(() => !catalog.entries.has('other'))
  assert.deepEqual(await names(n), ['clock__format', 'clock__now'])
})
test('stdio resumes once and stops after repeated exits', async (t) => {
  const url = new URL('../examples/clock.js', import.meta.url).href
  const spec = {
    ...clock,
    args: [
      '--input-type=module',
      '-e',
      "await import('" + url + "');setTimeout(()=>process.exit(0),350)",
    ],
    restartOnExit: true,
    maxRestarts: 1,
    restartDelay: 50,
  }
  const { catalog } = await fixture(t, { servers: { clock: spec } })
  const old = catalog.entries.get('clock')
  await until(() => catalog.entries.get('clock') !== old)
  await until(() => catalog.view()[0].supervision === 'crash-loop')
  assert.equal(catalog.view()[0].attempts, 1)
  assert.deepEqual(catalog.list(), [])
})
