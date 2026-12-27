<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { ScrollArea } from '@/components/ui'
import { gateway, preferences } from '@/stores'
import { Button } from '@/components/ui'
import { computed } from 'vue'
const p = preferences(),
  g = gateway()
const locked = computed(() => !g.connected || g.saving || g.data.starting)
const pins = computed({
  get: () => g.data.exposure.pins,
  set: (pins: string[]) => { void g.setExposure({ pins }) },
})
</script>
<template>
  <h1>设置</h1>
  <h2 class="mt-8">全局工具暴露模式</h2>
  <p class="sub mb-3" role="status">
    {{ !g.connected ? '等待网关连接' : g.data.starting ? '网关正在启动' :
      g.saving ? '正在保存…' : `/mcp 当前暴露 ${g.data.exposedCount} 个工具` }}
  </p>
  <p v-if="g.exposureError" role="alert">{{ g.exposureError }}</p>
  <div class="flex flex-wrap gap-2">
    <Button
      v-for="(label, key) in {
        router: '通用路由',
        native: '原生平铺',
        hybrid: '混合',
      }"
      :key="key"
      :disabled="locked"
      :aria-pressed="g.data.exposure.mode === key"
      :variant="g.data.exposure.mode === key ? 'default' : 'outline'"
      @click="g.setExposure({ mode: key })"
      >{{ label }}</Button
    >
  </div>
  <p class="sub mb-3">
    {{
      g.data.exposure.mode === 'native'
        ? '直接暴露全部可用工具。'
        : g.data.exposure.mode === 'router'
          ? '只暴露 list_servers、list_tools、call_tool。'
          : '保留三个路由工具，并直接暴露勾选的工具。未勾选时使用通用路由。'
    }}
  </p>
  <template v-if="g.data.exposure.mode === 'hybrid'">
    <ScrollArea class="mb-2 h-48 rounded-lg border p-2">
      <fieldset v-for="s in g.online" :key="s.id" class="mb-3 min-w-0">
        <legend class="break-all px-1 font-semibold">{{ s.id }}</legend>
        <label
          v-for="t in s.tools"
          :key="t.name"
          class="flex gap-2 break-all p-1"
          ><input v-model="pins" :disabled="locked" type="checkbox" :value="t.name" />{{
            t.name.slice(s.id.length + 2)
          }}</label
        >
      </fieldset>
    </ScrollArea>
    <Button variant="ghost" size="sm" :disabled="locked" @click="pins = []"
      >清空选择 ({{ pins.length }})</Button
    >
  </template>
  <Endpoint />
  <p class="sub">
    所有使用 /mcp 的客户端共享此设置。若工具列表未刷新，请重新连接客户端。
  </p>
  <h2 class="mt-8">外观</h2>
  <p class="sub">外观偏好仅保存在当前浏览器。</p>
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
  <label class="my-6 flex items-center gap-3"
    ><input type="checkbox" v-model="p.compact" />折叠侧栏</label
  >
  <Button variant="outline" @click="p.$reset()">恢复默认偏好</Button>
</template>
