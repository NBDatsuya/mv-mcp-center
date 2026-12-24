import { defineStore } from 'pinia'
import { state, reload, saveExposure } from '@/api'
import type { Snapshot, Exposure } from '@/types'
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
    busy: '',
    notice: '',
    seq: 0,
  }),
  getters: {
    endpoint: (s) => s.data.endpoint,
    online: (s) => s.data.servers.filter((x) => x.online),
    tools(): number {
      return this.online.reduce((n, s) => n + s.tools.length, 0)
    },
  },
  actions: {
    async setExposure(change: Partial<Exposure>) {
      if (this.saving || !this.connected || this.data.starting) return
      this.saving = true
      this.exposureError = ''
      try {
        await saveExposure({ ...this.data.exposure, ...change })
      } catch {
        this.exposureError = '无法确认设置是否已保存，请检查网关状态。'
      } finally {
        await this.sync()
        this.saving = false
      }
    },
    async sync() {
      const seq = ++this.seq
      try {
        const data = await state()
        if (this.seq === seq) {
          this.data = data
          this.connected = true
        }
      } catch {
        if (this.seq === seq) this.connected = false
      }
    },
    async load(id: string) {
      if (this.busy) throw Error('正在加载其他服务')
      this.busy = id
      this.notice = ''
      try {
        const d = await reload(id)
        this.notice =
          id +
          ' 已加载 · 新增 ' +
          d.added.length +
          ' · 更新 ' +
          d.changed.length +
          ' · 移除 ' +
          d.removed.length
      } finally {
        this.busy = ''
        await this.sync()
      }
    },
  },
})
