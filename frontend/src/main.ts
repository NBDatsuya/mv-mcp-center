import { createApp } from 'vue'
import { createPinia } from 'pinia'
import persisted from 'pinia-plugin-persistedstate'
import { router } from '@/router'
import App from './App.vue'
import './style.css'
import interUrl from './assets/InterVariable.woff2?inline'

// The gateway serves a fixed JS/CSS bundle. Register the WOFF2 bytes locally.
const bytes = Uint8Array.from(atob(interUrl.split(',')[1]!), c => c.charCodeAt(0))
const inter = new FontFace('MV Inter Variable', bytes, {
  weight: '100 900',
  display: 'swap',
})
document.fonts.add(inter)

createApp(App).use(createPinia().use(persisted)).use(router).mount('#app')
