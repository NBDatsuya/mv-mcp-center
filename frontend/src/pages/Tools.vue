<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, Search, Server } from 'lucide-vue-next'
import { ToolList } from '@/components/common'
import { ScrollArea } from '@/components/ui'
import { gateway } from '@/stores'
const g = gateway()
const q = ref('')
const selected = ref('')
const groups = computed(() => {
  const query = q.value.trim().toLowerCase()
  return g.online.map(({ id, tools, revision, serverVersion, updated }) => ({
    id,
    revision, serverVersion, updated,
    tools: id.includes(query) ? tools : tools.filter((tool) =>
      (tool.name + ' ' + (tool.description ?? '')).toLowerCase().includes(query)),
  })).filter((group) => !query || group.tools.length)
})
const current = computed(() => groups.value.find((group) => group.id === selected.value))
const count = computed(() => groups.value.reduce((total, group) => total + group.tools.length, 0))
watch(groups, () => {
  if (!current.value) selected.value = q.value.trim() ? groups.value[0]?.id ?? '' : ''
})
</script>
<template>
  <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <h1>工具目录</h1>
      <p class="sub" role="status">{{ g.connected ? '' : '上次同步 · ' }}{{ groups.length }} 个服务 · {{ count }} 个工具</p>
    </div>
    <label class="flex w-full items-center gap-2 rounded-lg border px-3 sm:w-72">
      <Search class="size-4 shrink-0 text-muted-foreground" />
      <input v-model="q" type="search" aria-label="搜索服务、工具名或描述"
        placeholder="搜索服务、工具名或描述" class="h-10 min-w-0 flex-1" />
    </label>
  </div>
  <!-- Reserve 3.5rem for the app bar, 4.5rem for page padding and 5.5rem for the directory header. -->
  <div class="grid min-h-[55dvh] grid-rows-[auto_1fr] overflow-hidden rounded-xl border lg:h-[max(20rem,calc(100dvh-13.5rem))] lg:min-h-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-1">
    <ScrollArea v-if="groups.length" as="nav" type="auto" aria-label="工具所属服务"
      class="max-h-56 border-b bg-muted/20 lg:h-full lg:max-h-none lg:border-r lg:border-b-0">
      <div class="space-y-1 p-2 pr-3">
      <button v-for="group in groups" :key="group.id" type="button"
        class="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left"
        :aria-pressed="selected === group.id"
        :class="selected === group.id ? 'bg-emerald-600/10 font-semibold text-emerald-800 dark:text-emerald-300' : 'hover:bg-muted'"
        @click="selected = group.id">
        <span class="min-w-0 flex-1 break-all">{{ group.id }}</span>
        <span class="text-xs tabular-nums">{{ group.tools.length }}</span>
        <ChevronRight class="size-4 shrink-0" />
      </button>
      </div>
    </ScrollArea>
    <section v-if="current" :key="current.id" class="flex min-h-0 min-w-0 flex-col">
      <h2 class="m-0 flex shrink-0 flex-wrap items-center gap-2 border-b bg-background px-4 py-3">
        <span class="break-all">{{ current.id }}</span>
        <span class="text-xs font-normal text-muted-foreground">{{ current.tools.length }} 个工具</span>
        <span v-if="current.revision" class="ml-auto break-all text-xs font-normal text-muted-foreground">
          {{ current.serverVersion ? '上游 ' + current.serverVersion + ' · ' : '' }}目录 #{{ current.revision }}
          <template v-if="current.updated"> · {{ new Date(current.updated).toLocaleTimeString() }} 加载</template>
        </span>
      </h2>
      <ScrollArea type="auto" class="max-h-[60dvh] lg:max-h-none lg:flex-1">
        <ToolList :tools="current.tools" />
      </ScrollArea>
    </section>
    <div v-else-if="groups.length" class="grid min-h-56 place-content-center justify-items-center gap-3 text-muted-foreground">
      <Server class="size-6" />
      <p>选择服务，查看工具和参数</p>
    </div>
    <p v-else class="col-span-full row-span-full grid place-items-center p-8 text-center text-muted-foreground">
      {{ !g.connected ? '等待网关连接' : q.trim() ? '没有匹配的服务或工具' : '暂无在线服务' }}
    </p>
  </div>
</template>
