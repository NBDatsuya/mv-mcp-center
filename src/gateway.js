import { createServer } from 'node:http'
import { ConfigWatcher, TagQueryEvaluator } from '#one-mcp'
import { isDeepStrictEqual } from 'node:util'
import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import {
  ErrorCode,
  McpError,
  ListToolsRequestSchema,
  CallToolRequestSchema,
  isInitializeRequest,
} from '@modelcontextprotocol/sdk/types.js'
import { routerTools, exposure, exposureSchema, route } from './router.js'
import { Catalog, parse } from './catalog.js'
import { basename, dirname, join } from 'node:path'

const MAX_SETTINGS_BYTES = 512 * 1024

/** Keep a missing settings file equivalent to a fresh router installation. */
async function readExposure(path) {
  try {
    return exposureSchema.parse(JSON.parse(await readFile(path, 'utf8')))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return { mode: 'router', pins: new Set() }
  }
}

/** Publish a complete settings file before switching any live sessions. */
async function saveExposure(path, { mode, pins }) {
  await mkdir(dirname(path), { recursive: true })
  const temp = path + '.' + randomUUID()
  try {
    await writeFile(temp, JSON.stringify({ mode, pins: [...pins] }), { flag: 'wx' })
    await rename(temp, path)
  } finally {
    await rm(temp, { force: true })
  }
}

const built = existsSync(
  new URL('../frontend/dist/index.html', import.meta.url),
)
const root = built ? '../frontend/dist/' : '../public/'
const pages = built
  ? new Map([
      ['/', ['index.html', 'text/html']],
      ['/app.js', ['app.js', 'text/javascript']],
      ['/index.css', ['index.css', 'text/css']],
    ])
  : new Map([
      ['/', ['index.html', 'text/html']],
      ['/ui.js', ['ui.js', 'text/javascript']],
      ['/ui.css', ['ui.css', 'text/css']],
    ])
export async function gateway(
  file,
  port = 0,
  { startupTimeoutMs = 15000, onListening } = {},
) {
  const ready = Promise.withResolvers()
  const settingsPath = join(dirname(file), 'work', basename(file) + '.exposure.json')
  let active = await readExposure(settingsPath)
  let starting = true
  const discovery = {
    initialized: 0,
    lists: 0,
    waited: 0,
    notificationErrors: 0,
  }
  const catalog = new Catalog(dirname(file)),
    sessions = new Map(),
    errors = new Set()
  const config = async () =>
    parse(JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')))
  let configError = false
  const stamp = () => {
    try {
      const s = statSync(file)
      return [s.ino, s.size, s.mtimeMs].join(':')
    } catch {
      return 'missing'
    }
  }
  let previous = stamp()
  let { servers: specs, watchConfig, presets } = await config()
  const watcher = new ConfigWatcher(file, {
    isReloadEnabled: () => watchConfig,
    getRuntimeEnvFilePath: () => file,
    checkRuntimeEnvModified: () => false,
    debounceMs: 200,
    checkFileModified: () => stamp() !== previous,
  })
  let updates = Promise.resolve()
  function serialize(action) {
    const next = updates.then(action)
    updates = next.catch(() => {})
    return next
  }
  async function applyChanges() {
    previous = stamp()
    const fresh = await config()
    for (const id of Object.keys(specs)) {
      if (!Object.hasOwn(fresh.servers, id)) {
        delete specs[id]
        errors.delete(id)
        await catalog.remove(id)
      }
    }
    for (const [id, spec] of Object.entries(fresh.servers)) {
      if (isDeepStrictEqual(specs[id], spec) && !errors.has(id)) continue
      try {
        await reload(id, spec, AbortSignal.timeout(15000))
      } catch {
        // A failed replacement leaves the active configuration in place.
        if (!Object.hasOwn(specs, id)) specs[id] = spec
      }
    }
    const changed = !isDeepStrictEqual(presets, fresh.presets)
    presets = fresh.presets
    if (changed) catalog.onChange()
    configError = false
  }
  watcher.on('reload', () => {
    void serialize(applyChanges).catch(() => {
      configError = true
    })
  })
  async function reload(id, spec, signal) {
    try {
      const changes = await catalog.reload(id, spec, signal)
      signal?.throwIfAborted()
      errors.delete(id)
      return changes
    } catch (e) {
      errors.add(id)
      throw e
    }
  }
  /** Notify only clients whose advertised list can change. */
  function notify(globalOnly = false) {
    for (const { server, mode } of sessions.values()) {
      const affected = mode === 'global' ? globalOnly || active.mode !== 'router'
        : !globalOnly && mode === 'hybrid'
      if (affected)
        server.sendToolListChanged().catch(() => {
          discovery.notificationErrors++
        })
    }
  }
  catalog.onChange = (id, spec) => {
    if (spec) specs[id] = spec
    if (starting) return
    notify()
  }
  function open(path, profile) {
    const { mode, preset } = profile
    const current = () => mode === 'global' ? active : profile
    const visible = (id) =>
      !preset ||
      (Object.hasOwn(presets, preset) &&
        Object.hasOwn(specs, id) &&
        TagQueryEvaluator.evaluate(presets[preset], specs[id].tags))
    const server = new Server(
      { name: 'mv-mcp-center', title: 'Minimum Viable MCP Center', version: '0.1.0' },
      { capabilities: { tools: { listChanged: mode !== 'router' } } },
    )
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID,
      onsessioninitialized: (id) => {
        discovery.initialized++
        sessions.set(id, { server, transport, path, mode })
      },
    })
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      discovery.lists++
      if (current().mode === 'router') return { tools: routerTools }
      if (starting) discovery.waited++
      await ready.promise
      const { mode, pins } = current()
      const tools = catalog.list().filter((t) => visible(t.name.split('__')[0]))
      if (mode === 'hybrid')
        return {
          tools: [...routerTools, ...tools.filter((t) => pins.has(t.name))],
        }
      if (
        !tools.length &&
        errors.size &&
        !catalog.view().some((s) => s.online)
      ) {
        throw new McpError(
          ErrorCode.InternalError,
          'No upstream initialized. Check gateway status and retry.',
        )
      }
      return { tools }
    })
    server.setRequestHandler(CallToolRequestSchema, async (req) => {
      try {
        await ready.promise
        const { mode, pins } = current()
        if (
          mode === 'router' ||
          (mode === 'hybrid' && !pins.has(req.params.name))
        )
          return await route(
            catalog,
            preset
              ? Object.fromEntries(
                  Object.entries(specs).filter(([id]) => visible(id)),
                )
              : specs,
            req.params,
          )
        if (!visible(req.params.name.split('__')[0]))
          throw Error('Tool not in preset')
        return await catalog.call(req.params)
      } catch {
        return {
          isError: true,
          content: [{ type: 'text', text: '调用未完成，请检查后端状态。' }],
        }
      }
    })
    server.onclose = () => sessions.delete(transport.sessionId)
    return { server, transport }
  }
  let origin
  const http = createServer(async (req, res) => {
    const answer = (status, obj) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(obj))
    }
    // Allow the static ScrollAreaViewport style emitted by the locked reka-ui version.
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'sha256-6kJHBrMeYPjuL963zk84BmND3Z4cszEoZMFiRK2nkPY='; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    )
    try {
      if (
        'http://' + req.headers.host !== origin ||
        (req.headers.origin && req.headers.origin !== origin)
      )
        return answer(403, {})
      const path = req.url
      if (path === '/favicon.ico') return answer(204, {})
      if (req.method === 'GET' && pages.has(path)) {
        const [page, type] = pages.get(path)
        res.setHeader('Content-Type', type + '; charset=utf-8')
        return res.end(await readFile(new URL(root + page, import.meta.url)))
      }
      if (path === '/api/state' && req.method === 'GET') {
        const live = new Map(catalog.view().map((s) => [s.id, s]))
        return answer(200, {
          starting,
          watchConfig,
          configError,
          presets: Object.keys(presets),
          discovery,
          endpoint: origin + '/mcp',
          exposure: { mode: active.mode, pins: [...active.pins] },
          exposedCount: active.mode === 'native' ? catalog.list().length
            : routerTools.length + (active.mode === 'hybrid'
              ? catalog.list().filter((tool) => active.pins.has(tool.name)).length : 0),
          sessions: sessions.size,
          servers: Object.keys(specs).map((id) => ({
            id,
            tools: [],
            online: false,
            transport: specs[id].url ? 'HTTP' : 'stdio',
            ...live.get(id),
            failed: errors.has(id),
          })),
        })
      }
      if (req.method === 'POST' && (path === '/api/exposure' || path.startsWith('/api/reload/'))) {
        if (
          req.headers.origin !== origin ||
          req.headers['x-mv-mcp-center'] !== 'local'
        )
          return answer(403, {})
        if (starting) return answer(503, { error: 'initializing' })
        if (path === '/api/exposure') {
          const chunks = []
          let bytes = 0
          for await (const chunk of req) {
            bytes += chunk.length
            if (bytes > MAX_SETTINGS_BYTES) return answer(413, {})
            chunks.push(chunk)
          }
          const next = exposureSchema.parse(JSON.parse(Buffer.concat(chunks).toString()))
          return await serialize(async () => {
            if (!isDeepStrictEqual(active, next)) {
              try {
                await saveExposure(settingsPath, next)
              } catch {
                return answer(500, { error: '保存失败' })
              }
              active = next
              notify(true)
            }
            return answer(200, { ok: true })
          })
        }
        const id = path.slice('/api/reload/'.length)
        return await serialize(async () => {
          const fresh = (await config()).servers
          if (!Object.hasOwn(fresh, id)) return answer(404, {})
          const delta = await reload(id, fresh[id], AbortSignal.timeout(15000))
          return answer(200, delta)
        })
      }
      const profile = exposure(path)
      if (!profile) return answer(404, {})
      let body
      if (req.method === 'POST') {
        const chunks = []
        let n = 0
        for await (const b of req) {
          n += b.length
          if (n > 8 * 1024 * 1024) return answer(413, {})
          chunks.push(b)
        }
        body = JSON.parse(Buffer.concat(chunks).toString())
      }
      const id = req.headers['mcp-session-id']
      let session = sessions.get(id)
      if (!id && isInitializeRequest(body)) {
        if (profile.preset && !Object.hasOwn(presets, profile.preset))
          return answer(404, {})
        session = open(path, profile)
        await session.server.connect(session.transport)
      }
      if (!session || (id && session.path !== path))
        return answer(id ? 404 : 400, {})
      await session.transport.handleRequest(req, res, body)
    } catch {
      if (!res.headersSent) answer(400, { error: '请检查配置和服务启动命令' })
      else res.end()
    }
  })
  await new Promise((ok, fail) =>
    http.once('error', fail).listen(port, '127.0.0.1', ok),
  )
  origin = 'http://127.0.0.1:' + http.address().port
  // Accept initialize immediately. Publish one settled snapshot for all initial readers.
  onListening?.(origin)
  const controller = new AbortController()
  const pending = new Set(Object.keys(specs))
  const initial = Promise.allSettled(
    Object.entries(specs).map(async ([id, spec]) => {
      try {
        await reload(id, spec, controller.signal)
      } finally {
        pending.delete(id)
      }
    }),
  )
  let timer
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      for (const id of pending) errors.add(id)
      controller.abort()
      resolve()
    }, startupTimeoutMs)
  })
  await Promise.race([initial, deadline])
  clearTimeout(timer)
  starting = false
  ready.resolve()
  watcher.startWatching()
  if (watchConfig && stamp() !== previous) watcher.emit('reload')
  return {
    origin,
    catalog,
    async close() {
      watcher.stopWatching()
      http.close()
      await updates
      await Promise.all([...sessions.values()].map((s) => s.server.close()))
      http.closeAllConnections()
      await catalog.close()
    },
  }
}
