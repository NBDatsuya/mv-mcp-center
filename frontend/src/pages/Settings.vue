<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { Button, Checkbox, Label, ScrollArea, Switch } from '@/components/ui'
import { gateway, preferences } from '@/stores'
import type { Exposure } from '@/types'
import { computed, ref, watch } from 'vue'
import { LoaderCircle } from 'lucide-vue-next'

const p = preferences()
const g = gateway()
const modes = { router: '通用路由', native: '原生平铺', hybrid: '混合' } as const
const draft = ref<Exposure | null>(null)
const baseline = ref<Exposure | null>(null)
const saved = ref(false)
const selection = computed(() => draft.value ?? g.data.exposure)
const selectedPins = computed(() => new Set(selection.value.pins))
const calls = computed(() => g.data.servers.reduce((sum, server) => sum + (server.calls ?? 0), 0))
const locked = computed(() => !g.connected || g.saving || g.data.starting)
const conflict = computed(() => !!baseline.value && !same(baseline.value, g.data.exposure))

/** Treat pin order as irrelevant when comparing a draft to a polled snapshot. */
function same(a: Exposure, b: Exposure): boolean {
  if (a.mode !== b.mode || a.pins.length !== b.pins.length) return false
  const names = new Set(a.pins)
  return b.pins.every((name) => names.has(name))
}

/** Keep the applied settings visible until the user explicitly saves. */
function edit(change: Partial<Exposure>): void {
  const next = { ...selection.value, ...change }
  saved.value = false
  g.exposureError = ''
  if (same(next, g.data.exposure)) return discard()
  baseline.value ??= g.data.exposure
  draft.value = next
}

function togglePin(name: string, checked: boolean): void {
  const next = new Set(selectedPins.value)
  if (checked) next.add(name)
  else next.delete(name)
  edit({ pins: [...next] })
}

function discard(): void {
  draft.value = null
  baseline.value = null
  saved.value = false
  g.exposureError = ''
}

async function save(): Promise<void> {
  if (!draft.value || locked.value || conflict.value) return
  if (await g.setExposure(draft.value)) {
    discard()
    saved.value = true
  }
}

watch(() => g.data.exposure, (current, previous) => {
  if (g.saving || same(current, previous)) return
  saved.value = false
  if (draft.value && same(current, draft.value)) discard()
})
</script>
<template>
  <h1>设置</h1>
  <h2 class="mt-8">全局工具暴露模式</h2>
  <p class="sub mb-4" role="status">
    {{ !g.connected ? '等待网关连接' : g.data.starting ? '网关正在启动' :
      `/mcp 正在使用“${modes[g.data.exposure.mode]}”，暴露 ${g.data.exposedCount} 个工具` }}
  </p>
  <div class="flex flex-wrap gap-2" role="group" aria-label="全局工具暴露模式">
    <Button
      v-for="(label, key) in modes"
      :key="key"
      :disabled="locked"
      :aria-pressed="selection.mode === key"
      :variant="selection.mode === key ? 'default' : 'outline'"
      @click="edit({ mode: key })"
      >{{ label }}</Button
    >
  </div>
  <p class="sub mb-3">
    {{
      selection.mode === 'native'
        ? '直接暴露全部可用工具。'
        : selection.mode === 'router'
          ? '只暴露 list_servers、list_tools、call_tool。'
          : '保留三个路由工具，并直接暴露勾选的工具。未勾选时使用通用路由。'
    }}
  </p>
  <template v-if="selection.mode === 'hybrid'">
    <ScrollArea class="mb-2 h-56 rounded-lg border p-3">
      <p v-if="!g.tools" class="sub">暂无可固定的在线工具</p>
      <fieldset v-for="s in g.online" :key="s.id" class="mb-3 min-w-0">
        <legend class="break-all px-1 font-semibold">{{ s.id }}</legend>
        <div v-for="t in s.tools" :key="t.name" class="flex items-center gap-2 px-1 py-1.5">
          <Checkbox :id="'pin-' + t.name" :disabled="locked" :model-value="selectedPins.has(t.name)"
            @update:model-value="togglePin(t.name, $event === true)" />
          <Label :for="'pin-' + t.name" class="cursor-pointer break-all font-mono leading-5">
            {{ t.name.slice(s.id.length + 2) }}
          </Label>
        </div>
      </fieldset>
    </ScrollArea>
    <Button variant="ghost" size="sm" :disabled="locked || !selectedPins.size" @click="edit({ pins: [] })"
      >清空选择 ({{ selectedPins.size }})</Button
    >
  </template>
  <p class="sub">保存后，所有使用 /mcp 的客户端都会收到更新。已开始的工具调用会继续执行。</p>
  <p v-if="calls" role="status" class="mt-2 font-medium text-amber-700 dark:text-amber-300">
    当前有 {{ calls }} 个工具调用正在执行。
  </p>
  <div class="my-5 flex flex-wrap items-center gap-3">
    <Button :disabled="locked || !draft || conflict" @click="save">
      <LoaderCircle v-if="g.saving" class="motion-safe:animate-spin" />
      {{ g.saving ? '正在保存…' : '保存更改' }}
    </Button>
    <Button variant="outline" :disabled="g.saving || !draft" @click="discard">取消更改</Button>
    <span v-if="!g.saving" role="status" class="text-sm text-muted-foreground">
      {{ draft ? '有未保存的更改' : saved ? '设置已保存' : '' }}
    </span>
  </div>
  <p v-if="!g.saving && conflict" class="mb-3 text-destructive" role="alert">
    其他窗口已修改全局设置。请取消更改，核对最新设置后再编辑。
  </p>
  <p v-else-if="g.exposureError" class="mb-3 text-destructive" role="alert">{{ g.exposureError }}</p>
  <Endpoint />
  <p class="sub">若工具列表未刷新，请重新连接客户端。</p>
  <h2 class="mt-8 border-t pt-6">外观</h2>
  <p class="sub mb-3">外观设置立即生效，仅保存在当前浏览器。</p>
  <div class="flex flex-wrap gap-2">
    <Button
      v-for="(label, key) in {
        system: '跟随系统',
        light: '浅色',
        dark: '深色',
      }"
      :key="key"
      :variant="p.theme === key ? 'default' : 'outline'"
      :aria-pressed="p.theme === key"
      @click="p.theme = key"
      >{{ label }}</Button
    >
  </div>
  <div class="my-6 flex items-center gap-3">
    <Switch id="compact-sidebar" v-model="p.compact" />
    <Label for="compact-sidebar">折叠侧栏</Label>
  </div>
  <Button variant="outline" @click="p.$reset()">恢复默认偏好</Button>
</template>
