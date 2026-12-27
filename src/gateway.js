import express from 'express'
import metadata from '#package' with { type: 'json' }
import { fileURLToPath } from 'node:url'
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
import { registry, RegistryError } from './registry.js'
import { basename, dirname, join } from 'node:path'

const MAX_SETTINGS_BYTES = 512 * 1024
const MAX_MCP_BYTES = 8 * 1024 * 1024

/** Keep accepting JSON from clients that omit the media type. */
function jsonBody(limit) {
  return express.json({ limit, type: () => true, inflate: false })
}

const ROUTER_OPTIONS = { caseSensitive: true, strict: true }

/** Allow the inline ScrollAreaViewport style emitted by the locked reka-ui version. */
function securityHeaders(_req, res, next) {
  res.set({
    'Cache-Control': 'no-store',
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'sha256-6kJHBrMeYPjuL963zk84BmND3Z4cszEoZMFiRK2nkPY='; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
  })
  next()
}

/** Reject noncanonical URLs before reading a potentially large MCP request. */
function selectProfile(req, res, next) {
  const profile = exposure(req.originalUrl, req.query, req.params.pins)
  if (!profile) return res.status(404).json({})
  res.locals.profile = profile
  next()
}

/** Keep parser and upstream details out of HTTP error responses. */
function handleError(error, _req, res, _next) {
  if (res.headersSent) return res.end()
  if (error instanceof RegistryError)
    return res.status(error.status).json({ error: error.message })
  if (error?.type === 'entity.too.large') return res.status(413).json({})
  if (error instanceof URIError) return res.status(404).json({})
  res.status(400).json({ error: '请检查配置和服务启动命令' })
}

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
const uiRoot = fileURLToPath(new URL(built ? '../frontend/dist/' : '../public/', import.meta.url))
const assets = built ? ['/app.js', '/index.css'] : ['/ui.js', '/ui.css']

/** Serve only the selected dashboard entry point and its two public assets. */
function sendPage(req, res) {
  const file = req.path === '/' ? 'index.html' : req.path.slice(1)
  res.sendFile(file, {
    root: uiRoot,
    lastModified: false,
    cacheControl: false,
    acceptRanges: false,
  })
}

export async function gateway(
  file,
  port = 0,
  { startupTimeoutMs = 15000, reloadTimeoutMs = 15000, onListening } = {},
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
  const services = registry(file, catalog, specs, errors)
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
        await reload(id, spec, AbortSignal.timeout(reloadTimeoutMs))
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
      // The catalog checks the deadline before publication. Cleanup may finish later.
      return await catalog.reload(id, spec, signal)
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
    if (spec) {
      specs[id] = spec
      errors.delete(id)
    }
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
      { name: 'mv-mcp-center', title: 'Minimum Viable MCP Center', version: metadata.version },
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
  const app = express()
  app.disable('x-powered-by')
  app.disable('etag')
  app.enable('case sensitive routing')
  app.enable('strict routing')

  /** Check the exact local host and port before dispatching any route. */
  function validateOrigin(req, res, next) {
    const source = req.get('origin')
    if ('http://' + req.get('host') !== origin || (source && source !== origin))
      return res.status(403).json({})
    next()
  }

  /** Bind every request to the original endpoint, including its preset. */
  async function handleMcp(req, res) {
    const path = req.originalUrl
    const profile = res.locals.profile
    const body = req.body
    const id = req.get('mcp-session-id')
    let session = sessions.get(id)
    if (!id && isInitializeRequest(body)) {
      if (profile.preset && !Object.hasOwn(presets, profile.preset))
        return res.status(404).json({})
      session = open(path, profile)
      await session.server.connect(session.transport)
    }
    if (!session || (id && session.path !== path))
      return res.status(id ? 404 : 400).json({})
    await session.transport.handleRequest(req, res, body)
  }

  const mcp = express.Router(ROUTER_OPTIONS)
  // Full paths keep /mcp distinct from /mcp/ and preserve the SDK request URL.
  mcp.route(['/mcp', '/mcp/router', '/mcp/hybrid/:pins'])
    .all(selectProfile)
    .post(jsonBody(MAX_MCP_BYTES))
    .all(handleMcp)

  app.use(securityHeaders, validateOrigin)
  app.use(mcp)
  app.use((req, res, next) => {
    if (req.url === '/favicon.ico') return res.status(204).end()
    if (req.url !== req.path || req.method === 'HEAD') return res.status(404).json({})
    next()
  })
  app.get(['/', ...assets], sendPage)

  const admin = express.Router(ROUTER_OPTIONS)
  admin.get('/state', (_req, res) => {
    const live = new Map(catalog.view().map((s) => [s.id, s]))
    res.json({
      version: metadata.version,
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
      activeCalls: catalog.activeCalls,
      servers: Object.keys(specs).map((id) => ({
        id,
        tools: [],
        online: false,
        transport: specs[id].url ? 'HTTP' : 'stdio',
        ...live.get(id),
        progress: catalog.busy.get(id),
        failed: errors.has(id),
      })),
    })
  })

  /** Validate management writes before parsing any request body. */
  function allowWrite(req, res, next) {
    if (req.get('origin') !== origin || req.get('x-mv-mcp-center') !== 'local')
      return res.status(403).json({})
    if (starting) return res.status(503).json({ error: 'initializing' })
    next()
  }

  admin.post('/exposure', allowWrite, jsonBody(MAX_SETTINGS_BYTES), (req, res) => {
    const settings = exposureSchema.parse(req.body)
    return serialize(async () => {
      if (!isDeepStrictEqual(active, settings)) {
        try {
          await saveExposure(settingsPath, settings)
        } catch {
          return res.status(500).json({ error: '保存失败' })
        }
        active = settings
        notify(true)
      }
      return res.json({ ok: true })
    })
  })

  admin.post('/servers', allowWrite, jsonBody(MAX_SETTINGS_BYTES), (req, res) =>
    serialize(async () => {
      const changes = await services.register(req.body, origin)
      res.status(201).json(changes)
    }),
  )
  admin.delete('/servers/:id', allowWrite, (req, res) => {
    const { id } = req.params
    if (req.path !== '/servers/' + id) return res.status(404).json({})
    return serialize(async () => {
      await services.unregister(id)
      res.status(204).end()
    })
  })

  admin.post('/reload/:id', allowWrite, (req, res) => {
    const { id } = req.params
    if (req.path !== '/reload/' + id) return res.status(404).json({})
    return serialize(async () => {
      const fresh = (await config()).servers
      if (!Object.hasOwn(fresh, id)) return res.status(404).json({})
      const delta = await reload(id, fresh[id], AbortSignal.timeout(reloadTimeoutMs))
      res.json(delta)
    })
  })

  app.use('/api', admin)
  app.use((_req, res) => res.status(404).json({}))
  app.use(handleError)

  const http = await new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', (error) => {
      if (error) return reject(error)
      resolve(server)
    })
  })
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
