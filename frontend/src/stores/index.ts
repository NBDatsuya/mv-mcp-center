import { defineStore } from 'pinia'
import { state, reload, saveExposure, updateService } from '@/api'
import type { Snapshot, Exposure, Registration } from '@/types'
export const preferences = defineStore('mv-preferences', {
  state: () => ({
    theme: 'system',
    compact: false,
  }),
  persist: {
    storage: localStorage,
    pick: ['theme', 'compact'],
  },
})
export const gateway = defineStore('gateway', {
  state: () => ({
    data: { servers: [], sessions: 0, endpoint: '', starting: true,
      exposure: { mode: 'router', pins: [] }, exposedCount: 0 } as Snapshot,
    saving: false,
    exposureError: '',
    connected: false,
    busy: null as { id: string, action: 'register' | 'remove' | 'reload' } | null,
    lastSync: 0,
    refreshing: false,
    seq: 0,
  }),
  getters: {
    endpoint: (s) => s.data.endpoint,
    online: (s) => s.data.servers.filter((x) => x.online),
    calls: (s) => s.data.activeCalls ?? s.data.servers.reduce(
      (total, x) => total + (x.calls ?? 0) + (x.previousCalls ?? 0), 0),
    tools(): number {
      return this.online.reduce((n, s) => n + s.tools.length, 0)
    },
  },
  actions: {
    async setExposure(settings: Exposure): Promise<boolean> {
      if (this.saving || !this.connected || this.data.starting) return false
      this.saving = true
      this.exposureError = ''
      try {
        await saveExposure(settings)
        return true
      } catch {
        this.exposureError = '无法确认设置是否已保存，请检查网关状态。'
        return false
      } finally {
        await this.sync()
        this.saving = false
      }
    },
    async sync(background = false) {
      if (background && this.refreshing) return
      this.refreshing = true
      const seq = ++this.seq
      try {
        const data = await state()
        if (this.seq === seq) {
          this.data = data
          this.lastSync = Date.now()
          this.connected = true
        }
      } catch {
        if (this.seq === seq) this.connected = false
      } finally {
        if (this.seq === seq) this.refreshing = false
      }
    },
    async changeService(id: string, registration?: Registration) {
      if (this.busy) throw Error('请等待当前操作完成')
      this.busy = { id, action: registration ? 'register' : 'remove' }
      try {
        await updateService(id, registration)
      } finally {
        await this.sync()
        this.busy = null
      }
    },
    async load(id: string, adding = false) {
      if (this.busy) throw Error('正在加载其他服务')
      this.busy = { id, action: adding ? 'register' : 'reload' }
      try {
        return await reload(id)
      } finally {
        await this.sync()
        this.busy = null
      }
    },
  },
})
