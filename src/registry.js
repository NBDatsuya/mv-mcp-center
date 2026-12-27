import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { parse } from './catalog.js'

const serviceId = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/)
const httpRegistration = z.strictObject({ id: serviceId, url: z.url() })
const cliTicket = z.strictObject({ ticket: z.uuidv4() })
const localRegistration = z.strictObject({
  id: serviceId,
  command: z.string().trim().min(1),
  args: z.array(z.string()),
  cwd: z.string().min(1),
})
const REGISTRATION_TIMEOUT_MS = 15_000

/** Only return fixed, public messages for management errors. */
export class RegistryError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** A local CLI can hand off a file, but the browser cannot specify a command or path. */
async function registration(body, origin) {
  const claim = cliTicket.safeParse(body)
  if (claim.success) {
    const path = join(homedir(), '.mv-mcp-center-' + claim.data.ticket + '.json')
    try {
      const data = localRegistration.parse(JSON.parse(await readFile(path, 'utf8')))
      await rm(path)
      return data
    } catch {
      throw new RegistryError(400, '本机登记请求无效或已失效')
    }
  }
  const { id, url } = httpRegistration.parse(body)
  const target = new URL(url)
  const self = new URL(origin)
  const local = ['localhost', 'localhost.', '127.0.0.1', '0.0.0.0', '[::1]', '[::ffff:7f00:1]']
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
      (local.includes(target.hostname) && (target.port || (target.protocol === 'http:' ? '80' : '443')) === (self.port || '80')))
    throw new RegistryError(400, '请填写其他服务的 HTTP(S) 地址，不要包含登录信息')
  return { id, url }
}

/** Keep the original JSON values, including uncompiled preset expressions. */
async function snapshot(file) {
  const source = await readFile(file, 'utf8')
  const raw = JSON.parse(source.replace(/^\uFEFF/, ''))
  parse(raw)
  return { source, raw }
}

/** Refuse stale edits after discovery and publish a complete file in one rename. */
async function persist(file, { source, raw }) {
  const temp = file + '.' + randomUUID()
  try {
    await writeFile(temp, JSON.stringify(raw, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
    if (await readFile(file, 'utf8') !== source)
      throw new RegistryError(409, '配置已被修改，请刷新后重试')
    await rename(temp, file)
  } catch (error) {
    if (error instanceof RegistryError) throw error
    throw new RegistryError(500, '无法保存服务配置')
  } finally {
    await rm(temp, { force: true }).catch(() => {})
  }
}

/** Run inside the gateway's configuration queue alongside watch and reload operations. */
export function registry(file, catalog, specs, errors) {
  return {
    async register(body, origin) {
      const { id, ...definition } = await registration(body, origin)
      const current = await snapshot(file)
      const { servers } = current.raw
      if (Object.hasOwn(servers, id) || Object.hasOwn(specs, id))
        throw new RegistryError(409, '服务名已登记，请更换名称或重载已有服务')
      servers[id] = definition
      const spec = parse(current.raw).servers[id]
      try {
        const signal = AbortSignal.timeout(REGISTRATION_TIMEOUT_MS)
        const changes = await catalog.reload(id, spec, signal, undefined, () => persist(file, current))
        errors.delete(id)
        return changes
      } catch (error) {
        if (error instanceof RegistryError) throw error
        throw new RegistryError(502, '无法连接服务或读取工具定义，未保存注册信息')
      }
    },
    async unregister(name) {
      const id = serviceId.parse(name)
      const current = await snapshot(file)
      if (!Object.hasOwn(specs, id) || !Object.hasOwn(current.raw.servers, id))
        throw new RegistryError(404, '服务不存在或已注销')
      delete current.raw.servers[id]
      await persist(file, current)
      delete specs[id]
      errors.delete(id)
      await catalog.remove(id)
    },
  }
}
