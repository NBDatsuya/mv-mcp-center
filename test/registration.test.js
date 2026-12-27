import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { gateway } from '../src/gateway.js'

const clock = { command: process.execPath, args: [resolve('examples/clock.js')] }

/** Each gateway gets its own temporary configuration and loopback port. */
async function fixture(t, servers = {}, watchConfig = false) {
  const dir = await mkdtemp(join(tmpdir(), 'mv-services-'))
  const file = join(dir, 'fixture.json')
  const raw = { watchConfig, presets: { demo: 'local' }, servers }
  await writeFile(file, JSON.stringify(raw))
  const app = await gateway(file)
  const { origin } = app
  const headers = { origin, 'x-mv-mcp-center': 'local', 'content-type': 'application/json' }
  const send = (method, path, body, h = headers) =>
    fetch(origin + '/api/' + path, { method, headers: h, body: JSON.stringify(body) })
  const state = async () => (await fetch(origin + '/api/state')).json()
  const saved = async () => JSON.parse(await readFile(file, 'utf8'))
  let closed = false
  const close = async () => {
    if (!closed) await app.close()
    closed = true
  }
  t.after(async () => {
    await close()
    await rm(dir, { force: true, recursive: true, maxRetries: 5 })
  })
  return { app, origin, file, raw, close, send, state, saved }
}

/** Connect through the same shared endpoint that agents use. */
async function connect(origin) {
  const client = new Client({ name: 'registry-test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(origin + '/mcp')))
  return client
}

test('management rejects forged writes, commands, bad definitions and failed candidates', async (t) => {
  const { origin, raw, send, saved, state } = await fixture(t, { current: clock })
  const definition = { id: 'relay', url: origin + '/mcp' }
  for (const headers of [{ origin }, { 'x-mv-mcp-center': 'local' },
    { origin: 'https://example.org', 'x-mv-mcp-center': 'local' }]) {
    assert.equal((await send('POST', 'servers', definition, headers)).status, 403)
    assert.equal((await send('DELETE', 'servers/current', undefined, headers)).status, 403)
  }
  for (const body of [definition, { id: 'bad', ...clock }, { ...definition, ...clock },
    { id: 'x', url: 'file:///tmp' }, { id: 'bad__name', url: 'http://localhost/' },
    { id: 'x', url: 'http://user:password@localhost/' }, { ticket: '../private' }]) {
    assert.equal((await send('POST', 'servers', body)).status, 400)
  }
  assert.equal((await send('DELETE', 'servers/%63urrent')).status, 404)
  assert.equal((await send('DELETE', 'servers/absent')).status, 404)
  const upstream = await fixture(t)
  const failed = await send('POST', 'servers', { id: 'relay', url: upstream.origin + '/missing' })
  assert.equal(failed.status, 502)
  assert.deepEqual(await saved(), raw)
  const snapshot = await state()
  assert.equal(snapshot.servers.length, 1)
  assert.equal(snapshot.servers[0].online, true)
  assert.ok(!JSON.stringify(snapshot).includes(clock.args[0]))
})

test('HTTP registration serializes duplicates, preserves presets and drains active calls', async (t) => {
  const upstream = await fixture(t, { time: clock })
  await upstream.send('POST', 'exposure', { mode: 'native', pins: [] })
  const { app, send, raw, saved, state, origin } = await fixture(t, { other: clock }, true)
  await send('POST', 'exposure', { mode: 'native', pins: [] })
  const one = await connect(origin)
  const two = await connect(origin)
  try {
    const url = upstream.origin + '/mcp'
    const add = () => send('POST', 'servers', { id: 'relay', url })
    const results = await Promise.all([add(), add()])
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
    assert.deepEqual(await saved(), { ...raw, servers: { ...raw.servers, relay: { url } } })
    const name = 'relay__time__now'
    assert.ok((await one.listTools()).tools.some((tool) => tool.name === name))
    assert.ok((await two.callTool({ name })).content[0].text)
    const entry = app.catalog.entries.get('relay')
    const started = Promise.withResolvers()
    const finish = Promise.withResolvers()
    const invoke = entry.client.callTool.bind(entry.client)
    entry.client.callTool = async (request) => {
      started.resolve()
      await finish.promise
      return invoke(request)
    }
    const pending = one.callTool({ name })
    await started.promise
    try {
      assert.equal((await send('DELETE', 'servers/relay')).status, 204)
      assert.equal((await two.callTool({ name })).isError, true)
      assert.ok((await two.callTool({ name: 'other__now' })).content[0].text)
      assert.deepEqual((await state()).servers.map((s) => s.id), ['other'])
      assert.deepEqual(await saved(), raw)
    } finally {
      finish.resolve()
    }
    assert.ok((await pending).content[0].text)
  } finally {
    await Promise.all([one.close(), two.close()])
  }
})

test('CLI registration survives restart and removal stays effective after restart', async (t) => {
  const { file, origin, close, state, saved } = await fixture(t)
  await promisify(execFile)(process.execPath, ['src/cli.js', 'register', 'time',
    clock.command, ...clock.args], {
    env: { ...process.env, MV_MCP_CENTER_PORT: new URL(origin).port },
    windowsHide: true,
  })
  assert.equal((await state()).servers[0].transport, 'stdio')
  assert.deepEqual((await saved()).servers.time, { ...clock, cwd: process.cwd() })
  await close()
  const next = await gateway(file)
  try {
    assert.ok((await next.catalog.call({ name: 'time__now' })).content[0].text)
    const response = await fetch(next.origin + '/api/servers/time', {
      method: 'DELETE', headers: { origin: next.origin, 'x-mv-mcp-center': 'local' },
    })
    assert.equal(response.status, 204)
  } finally {
    await next.close()
  }
  const final = await gateway(file)
  try {
    assert.deepEqual(final.catalog.view(), [])
  } finally {
    await final.close()
  }
})
