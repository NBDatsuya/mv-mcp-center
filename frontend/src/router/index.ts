import { createRouter, createWebHashHistory } from 'vue-router'
import { Servers, Tools, Clients, Settings, About } from '@/pages'
import { Server, Blocks, Plug, Settings2, Info } from 'lucide-vue-next'
export const sections = [
  { path: '/servers', label: '服务管理', icon: Server, component: Servers },
  { path: '/tools', label: '工具目录', icon: Blocks, component: Tools },
  { path: '/clients', label: '客户端接入', icon: Plug, component: Clients },
  { path: '/settings', label: '设置', icon: Settings2, component: Settings },
  { path: '/about', label: '关于和更新', icon: Info, component: About },
]
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [...sections, { path: '/:pathMatch(.*)*', redirect: '/servers' }],
})
