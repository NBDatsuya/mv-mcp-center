<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { Button, Checkbox, Label, ScrollArea, Switch } from '@/components/ui'
import { gateway, preferences } from '@/stores'
import type { Exposure } from '@/types'
import { computed, ref, watch } from 'vue'
import { Blocks, Check, LayoutGrid, LoaderCircle, Monitor, Moon, Network, Save, Sun } from 'lucide-vue-next'

const p = preferences()
const g = gateway()
const modes = {
  router: { label: '通用路由', icon: Network, help: '通过 3 个路由工具查找和调用服务。' },
  native: { label: '原生平铺', icon: LayoutGrid, help: '列出全部可用工具，按完整名称直接调用。' },
  hybrid: { label: '混合', icon: Blocks, help: '保留路由工具，额外列出你固定的工具。' },
} as const
const themes = {
  system: { label: '跟随系统', icon: Monitor },
  light: { label: '浅色', icon: Sun },
  dark: { label: '深色', icon: Moon },
} as const
const draft = ref<Exposure | null>(null)
const baseline = ref<Exposure | null>(null)
const saved = ref(false)
const selection = computed(() => draft.value ?? g.data.exposure)
const selectedPins = computed(() => new Set(selection.value.pins))
const calls = computed(() => g.calls)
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
  <h1 class="mb-8">设置</h1>
  <section aria-labelledby="exposure-heading" class="@container">
    <div class="flex flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between">
      <div>
        <h2 id="exposure-heading" class="mb-1.5 text-base">全局工具暴露模式</h2>
        <p class="text-sm text-muted-foreground" role="status">
          <template v-if="!g.connected">等待网关连接</template>
          <template v-else-if="g.data.starting">网关正在启动</template>
          <template v-else>
            <code>/mcp</code> 当前使用{{ modes[g.data.exposure.mode].label }}
            · <span class="tabular-nums">{{ g.data.exposedCount }}</span> 个工具
          </template>
        </p>
      </div>
      <div class="grid grid-cols-2 gap-2 @xs:w-60 @xs:shrink-0">
        <Button variant="outline" class="w-full px-2 transition-colors"
          :disabled="g.saving || !draft" @click="discard">取消更改</Button>
        <Button class="w-full gap-1.5 px-2 transition-colors has-[>svg]:px-2"
          :aria-busy="g.saving" :disabled="locked || !draft || conflict" @click="save">
          <LoaderCircle v-if="g.saving" aria-hidden="true" class="motion-safe:animate-spin" />
          <Check v-else-if="saved" aria-hidden="true" />
          <Save v-else aria-hidden="true" />
          <span aria-live="polite">{{ g.saving ? '保存中' : saved ? '已保存' : '保存更改' }}</span>
        </Button>
      </div>
    </div>

    <div class="mt-5 grid gap-3 @2xl:grid-cols-3" role="group" aria-labelledby="exposure-heading">
      <Button v-for="(mode, key) in modes" :key="key" variant="outline"
        class="h-auto w-full min-w-0 flex-col items-stretch justify-start gap-2 rounded-xl p-4 text-left whitespace-normal shadow-none transition-colors"
        :class="selection.mode === key
          ? 'border-primary bg-primary/5 hover:bg-primary/10 dark:bg-primary/10 dark:hover:bg-primary/15'
          : 'dark:bg-transparent dark:hover:bg-muted/50'"
        :disabled="locked" :aria-pressed="selection.mode === key" @click="edit({ mode: key })">
        <span class="flex items-center gap-2 font-semibold">
          <component :is="mode.icon" aria-hidden="true" :class="selection.mode === key ? 'text-primary' : 'text-muted-foreground'" />
          {{ mode.label }}
          <span aria-hidden="true" class="ml-auto grid size-4 place-items-center rounded-full border"
            :class="selection.mode === key ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/50'">
            <Check v-if="selection.mode === key" class="size-3" :stroke-width="3" />
          </span>
        </span>
        <span class="text-xs leading-5 font-normal text-muted-foreground">{{ mode.help }}</span>
      </Button>
    </div>

    <div v-if="selection.mode === 'hybrid'" class="mt-4 rounded-xl border">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <h3 class="font-medium">固定工具 <span class="ml-1 text-muted-foreground tabular-nums">{{ selectedPins.size }}</span></h3>
        <Button variant="ghost" size="sm" class="transition-colors"
          :disabled="locked || !selectedPins.size" @click="edit({ pins: [] })">清空选择</Button>
      </div>
      <ScrollArea class="h-56">
        <p v-if="!g.tools" class="p-4 text-muted-foreground">暂无可固定的在线工具</p>
        <fieldset v-for="s in g.online" :key="s.id" class="mx-4 my-3 min-w-0">
          <legend class="mb-1 break-all font-semibold">{{ s.id }}</legend>
          <div class="grid gap-x-6 @2xl:grid-cols-2">
            <div v-for="t in s.tools" :key="t.name" class="flex items-center gap-2 py-1.5">
              <Checkbox :id="'pin-' + t.name" :disabled="locked" :model-value="selectedPins.has(t.name)"
                @update:model-value="togglePin(t.name, $event === true)" />
              <Label :for="'pin-' + t.name" class="cursor-pointer break-all font-mono leading-5">
                {{ t.name.slice(s.id.length + 2) }}
              </Label>
            </div>
          </div>
        </fieldset>
      </ScrollArea>
    </div>
    <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs leading-5 text-muted-foreground">
      <p>保存后对所有接入 /mcp 的客户端生效，不中断正在执行的调用。</p>
      <span role="status" class="tabular-nums" :class="calls ? 'text-amber-700 dark:text-amber-300' : ''">
        {{ g.connected && !g.data.starting ? (calls ? `${calls} 个调用执行中` : '暂无进行中的调用') : '' }}
      </span>
    </div>
    <p v-if="!g.saving && conflict" class="mt-3 text-destructive" role="alert">
      其他窗口已修改全局设置。请取消更改，核对最新设置后再编辑。
    </p>
    <p v-else-if="g.exposureError" class="mt-3 text-destructive" role="alert">{{ g.exposureError }}</p>
    <Endpoint class="mt-5" />
  </section>

  <section aria-labelledby="appearance-heading" class="@container mt-8 border-t pt-7">
    <div class="flex items-center justify-between gap-3">
      <h2 id="appearance-heading" class="mb-0 text-base">外观</h2>
      <Button variant="ghost" size="sm" class="text-muted-foreground transition-colors" @click="p.$reset()">恢复默认偏好</Button>
    </div>
    <div class="mt-3 divide-y rounded-xl border px-4">
      <div class="flex flex-col gap-3 py-4 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <div>
          <h3 id="theme-heading" class="font-medium">主题</h3>
          <p class="mt-1 text-xs leading-5 text-muted-foreground">外观偏好立即生效，仅保存在当前浏览器。</p>
        </div>
        <div role="group" aria-labelledby="theme-heading"
          class="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 @sm:w-80">
          <Button v-for="(theme, key) in themes" :key="key" size="sm" variant="ghost"
            class="w-full gap-1.5 px-1 transition-colors has-[>svg]:px-1"
            :class="p.theme === key ? 'bg-background shadow-xs hover:bg-background dark:hover:bg-background' : 'text-muted-foreground'"
            :aria-pressed="p.theme === key" @click="p.theme = key">
            <component :is="theme.icon" aria-hidden="true" class="hidden @sm:block" />
            {{ theme.label }}
          </Button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-3 py-4">
        <Label for="compact-sidebar">折叠侧栏</Label>
        <Switch id="compact-sidebar" v-model="p.compact" class="transition-colors" />
      </div>
    </div>
  </section>
</template>
