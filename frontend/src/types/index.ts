export interface Registration {
  id: string
  url: string
}
export interface Exposure {
  mode: 'router' | 'native' | 'hybrid'
  pins: string[]
}
export interface Tool {
  name: string
  description?: string
  inputSchema: Record<string, unknown>
}
export interface Service {
  id: string
  online: boolean
  transport: string
  updated?: number
  calls?: number
  failed: boolean
  tools: Tool[]
}
export interface Snapshot {
  version?: string
  exposure: Exposure
  exposedCount: number
  starting: boolean
  servers: Service[]
  sessions: number
  endpoint: string
}
export interface Changes {
  added: string[]
  removed: string[]
  changed: string[]
}
