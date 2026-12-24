<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { ScrollArea } from '@/components/ui'
import { gateway, preferences } from '@/stores'
import { Button } from '@/components/ui'
const p = preferences(),
  g = gateway()
</script>
<template>
  <h1>设置</h1>
  <p class="sub">偏好仅保存在当前浏览器。</p>
  <h2 class="mt-8">工具暴露模式</h2>
  <div class="flex flex-wrap gap-2">
    <Button
      v-for="(label, key) in {
        router: '通用路由',
        native: '原生平铺',
        hybrid: '混合',
      }"
      :key="key"
      :aria-pressed="p.mode === key"
      :variant="p.mode === key ? 'default' : 'outline'"
      @click="p.mode = key"
      >{{ label }}</Button
    >
  </div>
  <p class="sub mb-3">
    {{
      p.mode === 'native'
        ? '直接暴露全部可用工具。'
        : p.mode === 'router'
          ? '只暴露 list_servers、list_tools、call_tool。'
          : '保留三个路由工具，并直接暴露勾选的工具。未勾选时使用通用路由。'
    }}
  </p>
  <template v-if="p.mode === 'hybrid'">
    <ScrollArea class="mb-2 h-48 rounded-lg border p-2">
      <div v-for="s in g.online" :key="s.id">
        <label
          v-for="t in s.tools"
          :key="t.name"
          class="flex gap-2 break-all p-1"
          ><input v-model="p.pins" type="checkbox" :value="t.name" />{{
            t.name
          }}</label
        >
      </div>
    </ScrollArea>
    <Button variant="ghost" size="sm" @click="p.pins = []"
      >清空选择 ({{ p.pins.length }})</Button
    >
  </template>
  <Endpoint />
  <p class="sub">
    选择只改变推荐接入地址，不自动修改客户端。混合模式的勾选仅用于快捷调用，不限制其他工具的访问。
  </p>
  <h2 class="mt-8">外观</h2>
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
