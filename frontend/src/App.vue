<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useIntervalFn, usePreferredDark } from '@vueuse/core'
import { PanelLeft, ChevronRight, Monitor, Sun, Moon } from 'lucide-vue-next'
import { Button, ScrollArea } from '@/components/ui'
import { sections } from '@/router'
import { gateway, preferences } from '@/stores'
const store = gateway(),
  pref = preferences(),
  dark = usePreferredDark()
watchEffect(() =>
  document.documentElement.classList.toggle(
    'dark',
    pref.theme === 'dark' || (pref.theme === 'system' && dark.value),
  ),
)
void store.sync()
const NORMAL_POLL_MS = 5000
const PROGRESS_POLL_MS = 750
const interval = computed(() => store.connected && (store.busy ||
  store.data.servers.some((service) => service.progress || service.previousCalls))
  ? PROGRESS_POLL_MS : NORMAL_POLL_MS)
useIntervalFn(() => void store.sync(true), interval)
</script>
<template>
  <div class="flex h-dvh text-sm">
    <aside
      :class="[
        'flex shrink-0 flex-col border-r bg-sidebar p-3 max-sm:w-14 max-sm:p-1.5',
        pref.compact ? 'w-16' : 'w-60',
      ]"
    >
      <div
        class="mb-8 flex h-12 items-center gap-2.5 px-1 font-semibold tracking-tight"
      >
        <svg class="size-8 shrink-0" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="#087c66" />
          <path
            d="M6 22V10l5 7 5-7 5 12 5-12"
            stroke="white"
            stroke-width="2.6"
            stroke-linejoin="round"
            stroke-linecap="round"
            fill="none"
          />
        </svg>
        <span :class="pref.compact ? 'sr-only' : 'max-sm:sr-only text-base leading-tight'">
          Minimum Viable <span class="block">MCP Center</span>
        </span>
      </div>
      <nav class="flex flex-col gap-1">
        <RouterLink
          v-for="s in sections"
          :key="s.path"
          :to="s.path"
          :title="s.label"
          :aria-label="s.label"
          class="flex h-10 items-center gap-3 rounded-lg px-2.5 text-muted-foreground hover:bg-muted"
        >
          <component :is="s.icon" class="size-[18px] shrink-0" /><template
            v-if="!pref.compact"
            ><span class="max-sm:hidden">{{ s.label }}</span>
            <small
              v-if="store.connected && (s.path === '/servers' || s.path === '/tools')"
              class="ml-auto tabular-nums max-sm:hidden"
              >{{
                s.path === '/servers' ? store.data.servers.length : store.tools
              }}</small
            ></template
          >
        </RouterLink>
      </nav>
      <div
        class="mt-auto border-t px-2 pt-4 pb-2 text-xs text-muted-foreground"
      >
        <RouterLink to="/about" aria-label="查看网关版本和更新"
          class="flex items-center gap-2 hover:text-foreground">
          <Monitor class="size-4 shrink-0" /><span
            v-if="!pref.compact"
            class="max-sm:hidden"
            >{{ store.data.version || '本地网关' }}</span
          >
        </RouterLink>
      </div>
    </aside>
    <div class="flex min-w-0 flex-1 flex-col">
      <header
        class="flex h-14 shrink-0 items-center gap-3 border-b px-4 sm:px-6"
      >
        <Button
          variant="ghost"
          size="icon"
          class="max-sm:hidden"
          aria-label="折叠侧栏"
          @click="pref.compact = !pref.compact"
          ><PanelLeft
        /></Button>
        <span class="text-muted-foreground max-sm:hidden">工作区</span
        ><ChevronRight class="size-3 text-muted-foreground max-sm:hidden" />
        {{ sections.find((s) => s.path === $route.path)?.label }}
        <span class="ml-auto flex items-center gap-2 text-xs"
          ><i
            class="size-2 rounded-full"
            :class="store.connected ? 'bg-emerald-500' : 'bg-amber-500'"
          />{{ store.connected ? '网关在线' : '连接中断' }}</span
        >
        <Button
          variant="ghost"
          size="icon"
          aria-label="切换明暗主题"
          @click="
            pref.theme =
              pref.theme === 'dark' || (pref.theme === 'system' && dark)
                ? 'light'
                : 'dark'
          "
          ><Moon class="dark:hidden" /><Sun class="hidden dark:block"
        /></Button>
      </header>
      <p v-if="!store.connected && store.lastSync" role="alert"
        class="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-800 dark:text-amber-200">
        数据已过期。以下为 {{ new Date(store.lastSync).toLocaleString() }} 的快照，正在重新连接。
      </p>
      <ScrollArea class="min-h-0 flex-1" type="auto"
        ><main class="mx-auto max-w-6xl p-4 sm:p-9"><RouterView /></main
      ></ScrollArea>
    </div>
  </div>
</template>
