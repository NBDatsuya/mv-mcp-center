import { defineStore } from 'pinia'
import { state, reload } from '@/api'
import type { Snapshot } from '@/types'
export const preferences = defineStore('mv-preferences', {
  state: () => ({
    theme: 'system',
    compact: false,
    mode: 'router',
    pins: [] as string[],
  }),
  persist: {
    storage: localStorage,
    pick: ['theme', 'compact', 'mode', 'pins'],
  },
})
export const gateway = defineStore('gateway', {
  state: () => ({
    data: { servers: [], sessions: 0, endpoint: '' } as Snapshot,
    connected: false,
    busy: '',
    notice: '',
    seq: 0,
  }),
  getters: {
    endpoint(s): string {
      const p = preferences(),
        url = s.data.endpoint
      if (!url || p.mode === 'native') return url
      if (p.mode === 'hybrid' && p.pins.length)
        return url + '/hybrid/' + p.pins.join(',')
      return url + '/router'
    },
    online: (s) => s.data.servers.filter((x) => x.online),
    tools(): number {
      return this.online.reduce((n, s) => n + s.tools.length, 0)
    },
  },
  actions: {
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
