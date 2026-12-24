import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { gateway } from '../src/gateway.js'

async function nativeSettings(dir, name) {
  await mkdir(join(dir, 'work'), { recursive: true })
  await writeFile(join(dir, 'work', name + '.exposure.json'),
    JSON.stringify({ mode: 'native', pins: [] }))
}

test('two clients, isolated schema swap, rollback and HTTP upstream', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'mv-mcp-center-'))
  const file = join(dir, 'test.json')
  const clock = {
    command: process.execPath,
    args: [resolve('examples/clock.js')],
  }
  const save = (spec) =>
    writeFile(file, JSON.stringify({ servers: { a: spec, b: clock } }))
  await save(clock)
  await nativeSettings(dir, 'test.json')
  const app = await gateway(file)
  const clients = []
  let relay
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()))
    await relay?.close()
    await app.close()
    await rm(dir, { recursive: true, force: true })
  })
  async function client(origin) {
    const c = new Client({ name: 'mv-mcp-center-test', version: '1' })
    clients.push(c)
    await c.connect(new StreamableHTTPClientTransport(new URL(origin + '/mcp')))
    return c
  }
  const [one, two] = await Promise.all([client(app.origin), client(app.origin)])
  assert.equal((await one.listTools()).tools.length, 4)
  await Promise.all(
    Array.from({ length: 32 }, async (_, i) => {
      const r = await (i % 2 ? one : two).callTool({
        name: 'a__format',
        arguments: { iso: new Date(i * 1000).toISOString(), timeZone: 'UTC' },
      })
      assert.equal(
        r.content[0].text,
        new Date(i * 1000).toLocaleString('zh-CN', { timeZone: 'UTC' }),
      )
    }),
  )
  const post = (origin = app.origin) =>
    fetch(app.origin + '/api/reload/a', {
      method: 'POST',
      headers: { origin, 'x-mv-mcp-center': 'local' },
    })
  assert.equal((await post('https://example.com')).status, 403)
  await save({ command: process.execPath, args: ['-e', 'process.exit(1)'] })
  assert.equal((await post()).status, 400)
  assert.ok((await two.callTool({ name: 'a__now' })).content[0].text)
  const changed = join(dir, 'changed.mjs')
  const source = await import('node:fs/promises').then((fs) =>
    fs.readFile('examples/clock.js', 'utf8'),
  )

  const mod = source
    .replaceAll(
      "'@modelcontextprotocol/sdk/server/",
      "'" +
        new URL(
          '../node_modules/@modelcontextprotocol/sdk/dist/esm/server/',
          import.meta.url,
        ).href,
    )
    .replace("'zod'", "'" + import.meta.resolve('zod') + "'")
    .replace(
      /iso:\s*z\.string\(\)/,
      'extra:z.string().optional(),iso:z.string()',
    )
  await writeFile(changed, mod)
  await save({ ...clock, args: [changed] })
  assert.deepEqual((await (await post()).json()).changed, ['a__format'])
  const list = (await one.listTools()).tools
  assert.ok(
    list.find((x) => x.name === 'a__format').inputSchema.properties.extra,
  )
  assert.ok(
    !list.find((x) => x.name === 'b__format').inputSchema.properties.extra,
  )
  const second = join(dir, 'relay.json')
  await writeFile(
    second,
    JSON.stringify({ servers: { relay: { url: app.origin + '/mcp' } } }),
  )
  await nativeSettings(dir, 'relay.json')
  relay = await gateway(second)
  assert.equal((await (await client(relay.origin)).listTools()).tools.length, 4)
})

const clockPath = resolve('examples/clock.js')
const fast = { command: process.execPath, args: [clockPath] }
const failed = { command: process.execPath, args: ['-e', 'process.exit(1)'] }
const stalled = {
  command: process.execPath,
  args: ['-e', 'setInterval(()=>{},1000)'],
}
async function cold(t, servers, startupTimeoutMs = 5000) {
  const dir = await mkdtemp(join(tmpdir(), 'mv-cold-'))
  const file = join(dir, 'test.json')
  await writeFile(file, JSON.stringify({ servers }))
  const listening = Promise.withResolvers()
  await nativeSettings(dir, 'test.json')
  const running = gateway(file, 0, {
    startupTimeoutMs,
    onListening: listening.resolve,
  })
  const origin = await listening.promise
  const clients = []
  t.after(async () => {
    await Promise.all(clients.map((c) => c.close()))
    await (await running).close()
    await rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 })
  })
  const connect = async () => {
    const c = new Client({ name: 'cold-check', version: '1' })
    clients.push(c)
    await c.connect(new StreamableHTTPClientTransport(new URL(origin + '/mcp')))
    return c
  }
  const state = async () => (await fetch(origin + '/api/state')).json()
  return { connect, state, running }
}

test(
  'first discovery on two sessions waits for slow backend and excludes failed backend',
  { timeout: 10000 },
  async (t) => {
    const slow = {
      command: process.execPath,
      args: [
        '-e',
        'setTimeout(()=>import(process.argv[1]),900)',
        new URL('../examples/clock.js', import.meta.url).href,
      ],
    }
    const { connect, state } = await cold(t, { fast, slow, failed })
    const clients = await Promise.all([connect(), connect()])
    const results = await Promise.all(clients.map((c) => c.listTools()))
    for (const result of results)
      assert.deepEqual(result.tools.map((x) => x.name).sort(), [
        'fast__format',
        'fast__now',
        'slow__format',
        'slow__now',
      ])
    const s = await state()
    assert.equal(s.discovery.waited, 2)
    assert.equal(s.starting, false)
    assert.equal(s.servers.find((x) => x.id === 'failed').failed, true)
  },
)
test(
  'hung backend hits overall deadline while healthy tools remain discoverable',
  { timeout: 7000 },
  async (t) => {
    const { connect, state } = await cold(t, { fast, stalled }, 1500)
    const c = await connect()
    assert.equal((await c.listTools()).tools.length, 2)
    const s = await state()
    assert.equal(s.discovery.waited, 1)
    assert.equal(s.servers.find((x) => x.id === 'stalled').failed, true)
  },
)
test(
  'total failure returns a protocol error, not a successful empty list',
  { timeout: 7000 },
  async (t) => {
    const { connect } = await cold(t, { failed })
    const c = await connect()
    await assert.rejects(c.listTools(), /No upstream initialized/)
  },
)
