import type { Snapshot, Changes } from '@/types'
export async function state(): Promise<Snapshot> {
  const r = await fetch('/api/state')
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
