<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Plus,
  Search,
  RefreshCw,
  ChevronDown,
  Terminal,
  Globe,
  X,
  Cable,
} from 'lucide-vue-next'
import { Button, ScrollArea } from '@/components/ui'
import { ToolList, Endpoint } from '@/components/common'
import { gateway } from '@/stores'
const g = gateway(),
  q = ref(''),
  filter = ref('全部'),
  expanded = ref(''),
  dialog = ref<HTMLDialogElement>(),
  id = ref(''),
  error = ref('')
const list = computed(() =>
  g.data.servers.filter(
    (s) =>
      s.id.includes(q.value.trim().toLowerCase()) &&
      (filter.value === '全部' ||
        (s.online ? '在线' : '离线') === filter.value),
  ),
)
async function load(name: string, adding = false) {
  error.value = ''
  if (adding && g.data.servers.some((s) => s.id === name)) {
    error.value = '此服务已经注册，请直接重载。'
    return
  }
  try {
    await g.load(name)
    if (adding) {
      q.value = ''
      filter.value = '全部'
      expanded.value = name
      dialog.value?.close()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载失败'
  }
}
function openRegistration() {
  error.value = ''
  id.value = ''
  dialog.value?.showModal()
}
</script>
<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1>服务管理</h1>
      <p class="sub">
        {{ g.online.length }} 个服务在线，提供 {{ g.tools }} 个工具
      </p>
    </div>
    <Button
      @click="openRegistration"
      ><Plus />注册服务</Button
    >
  </div>
  <div class="my-6 flex flex-wrap items-center justify-between gap-3">
    <div class="flex rounded-lg bg-muted p-1">
      <button
        v-for="f in ['全部', '在线', '离线']"
        :key="f"
        class="rounded-md px-3 py-1 text-xs"
        :class="
          filter === f ? 'bg-background shadow-sm' : 'text-muted-foreground'
        "
        @click="filter = f"
      >
        {{ f }}
      </button>
    </div>
    <label class="flex items-center gap-2 rounded-lg border px-3"
      ><Search class="size-4 text-muted-foreground" /><input
        v-model="q"
        type="search"
        placeholder="搜索服务"
        class="h-9 w-40 outline-none"
    /></label>
  </div>
  <p role="status" v-if="g.notice || error" class="mb-4 break-all text-sm">
    {{ error || g.notice }}
  </p>
  <div class="overflow-hidden rounded-xl border shadow-xs">
    <article v-for="s in list" :key="s.id" class="border-b last:border-none">
      <div class="flex items-center gap-2 p-3 sm:gap-5 sm:p-5">
        <button
          class="flex min-w-0 flex-1 items-center gap-3 text-left"
          :aria-expanded="expanded === s.id"
          @click="expanded = expanded === s.id ? '' : s.id"
        >
          <span
            class="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted/60 max-sm:hidden"
            ><component
              :is="s.transport === 'HTTP' ? Globe : Terminal"
              class="size-5"
          /></span>
          <span class="min-w-0"
            ><strong class="block truncate text-base">{{ s.id }}</strong
            ><span class="text-xs text-muted-foreground"
              >{{ s.transport }}　·　{{ s.tools.length }} 个工具</span
            ></span
          >
        </button>
        <span class="text-xs text-muted-foreground max-md:hidden">{{
          s.updated
            ? '加载于 ' + new Date(s.updated).toLocaleTimeString()
            : '未加载'
        }}</span>
        <span
          class="rounded-full px-2.5 py-1 text-xs"
          :class="
            s.online && !s.failed
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'bg-orange-500/10 text-orange-600'
          "
          >{{
            s.failed
              ? s.online
                ? '保留旧版'
                : '加载失败'
              : s.online
                ? '在线'
                : '离线'
          }}</span
        >
        <Button
          size="sm"
          variant="outline"
          :disabled="!!g.busy || !g.connected"
          @click="load(s.id)"
          :aria-label="'重载 ' + s.id"
          ><RefreshCw :class="{ 'animate-spin': g.busy === s.id }" /><span
            class="max-sm:hidden"
            >重载</span
          ></Button
        >
        <Button
          size="icon"
          variant="ghost"
          aria-label="展开工具"
          @click="expanded = expanded === s.id ? '' : s.id"
          ><ChevronDown :class="{ 'rotate-180': expanded === s.id }"
        /></Button>
      </div>
      <ScrollArea
        v-if="expanded === s.id"
        class="border-t bg-muted/20"
        :style="{ height: Math.min(360, 12 + s.tools.length * 83) + 'px' }"
        ><ToolList :tools="s.tools"
      /></ScrollArea>
    </article>
    <p v-if="!list.length" class="p-8 text-center text-muted-foreground">
      {{
        !g.connected
          ? '无法连接到网关'
          : g.data.servers.length
            ? '没有匹配的服务'
            : '暂无服务，请先注册'
      }}
    </p>
  </div>
  <div class="mt-9 flex items-center justify-between">
    <h2 class="flex items-center gap-2">
      <Cable class="size-4" />客户端接入地址
    </h2>
    <RouterLink
      to="/clients"
      class="text-xs text-muted-foreground hover:underline"
      >查看接入方法 →</RouterLink
    >
  </div>
  <Endpoint />
  <dialog
    ref="dialog"
    class="m-auto w-[min(92vw,460px)] rounded-xl border bg-background p-6 text-foreground shadow-lg backdrop:bg-black/40"
  >
    <form @submit.prevent="load(id, true)">
      <div class="flex justify-between">
        <h2>注册服务</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="关闭"
          @click="dialog?.close()"
          ><X
        /></Button>
      </div>
      <p class="sub">
        先在 mv-mcp-center.local.json 的 servers
        中添加可信配置，保存后填写对应的服务名。注册会立即启动该服务。
      </p>
      <pre class="my-4 rounded-lg bg-muted p-3">
"example": {
  "url": "http://127.0.0.1:8080/mcp"
}</pre>
      <label
        >服务名<input
          class="my-2 block w-full rounded-md border p-2"
          required
          v-model.trim="id"
          pattern="[a-z][a-z0-9\-]{0,30}"
          placeholder="example"
      /></label>
      <p role="alert" class="text-destructive">{{ error }}</p>
      <Button class="mt-4 w-full" :disabled="!!g.busy || !g.connected"
        >读取并注册</Button
      >
    </form>
  </dialog>
</template>

