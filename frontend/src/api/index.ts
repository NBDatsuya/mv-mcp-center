import type { Snapshot, Changes, Exposure, Registration } from '@/types'

/** Only HTTP definitions can be submitted from the browser. */
export async function updateService(id: string, registration?: Registration): Promise<void> {
  const path = registration ? '/api/servers' : '/api/servers/' + encodeURIComponent(id)
  const response = await fetch(path, {
    method: registration ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json', 'x-mv-mcp-center': 'local' },
    body: registration ? JSON.stringify(registration) : undefined,
  })
  if (!response.ok) {
    const detail: unknown = await response.json()
    if (detail && typeof detail === 'object' && 'error' in detail && typeof detail.error === 'string')
      throw Error(detail.error)
    throw Error('操作失败，请刷新后检查服务状态')
  }
}
export async function saveExposure(settings: Exposure): Promise<void> {
  const response = await fetch('/api/exposure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-mv-mcp-center': 'local' },
    body: JSON.stringify(settings),
  })
  if (!response.ok) throw Error('保存失败')
}
const STATE_TIMEOUT_MS = 5000
export async function state(): Promise<Snapshot> {
  const r = await fetch('/api/state', { signal: AbortSignal.timeout(STATE_TIMEOUT_MS) })
  if (!r.ok) throw Error('网关不可用')
  return r.json()
}
export async function reload(id: string): Promise<Changes> {
  const r = await fetch('/api/reload/' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'x-mv-mcp-center': 'local' },
  })
  if (!r.ok)
    throw Error(
      r.status === 404
        ? '配置文件里找不到这个服务名'
        : '加载失败，请检查服务配置和启动命令',
    )
  return r.json()
}
