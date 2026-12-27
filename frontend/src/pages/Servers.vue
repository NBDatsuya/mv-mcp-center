<script setup lang="ts">
import { computed, ref } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import {
  Plus,
  CircleCheck,
  LoaderCircle,
  Search,
  RefreshCw,
  ChevronDown,
  Terminal,
  Globe,
  X,
  Cable,
  Trash2,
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
  url = ref(''),
  action = ref<'register' | 'existing' | 'remove'>('register'),
  error = ref('')
const locked = computed(() => !!g.busy || !g.connected || g.data.starting)
const toast = ref('')
const TOAST_DURATION_MS = 3500
const { start: dismissLater } = useTimeoutFn(
  () => { toast.value = '' },
  TOAST_DURATION_MS,
  { immediate: false },
)
const list = computed(() =>
  g.data.servers.filter(
    (s) =>
      s.id.includes(q.value.trim().toLowerCase()) &&
      (filter.value === '全部' ||
        (s.online ? '在线' : '离线') === filter.value),
  ),
)
async function load(name: string, adding = false): Promise<void> {
  toast.value = ''
  error.value = ''
  if (adding && g.data.servers.some((s) => s.id === name)) {
    error.value = '此服务已经注册，请直接重载。'
    return
  }
  try {
    if (!adding || action.value === 'existing') await g.load(name)
    else await g.changeService(name, { id: name, url: url.value })
    if (adding) {
      q.value = ''
      filter.value = '全部'
      expanded.value = name
      dialog.value?.close()
      g.notice = ''
      toast.value = name + ' 注册成功'
      dismissLater()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '加载失败'
  }
}
function openRegistration(name = ''): void {
  toast.value = ''
  error.value = ''
  action.value = name ? 'remove' : 'register'
  id.value = name
  url.value = ''
  dialog.value?.showModal()
}

/** Only unregister the service named in the confirmation dialog. */
async function submit(): Promise<void> {
  if (locked.value) return
  if (action.value !== 'remove') return load(id.value, true)
  error.value = ''
  try {
    await g.changeService(id.value)
    if (expanded.value === id.value) expanded.value = ''
    dialog.value?.close()
  } catch (e) {
    error.value = e instanceof Error ? e.message : '注销失败'
  }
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
      :disabled="locked"
      @click="openRegistration()"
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
          :disabled="locked"
          @click="load(s.id)"
          :aria-label="'重载 ' + s.id"
          ><RefreshCw :class="{ 'animate-spin': g.busy === s.id }" /><span
            class="max-sm:hidden"
            >重载</span
          ></Button
        >
        <Button
          size="sm"
          variant="ghost"
          class="text-destructive"
          :disabled="locked"
          :aria-label="'注销 ' + s.id"
          @click="openRegistration(s.id)"
          ><Trash2 /><span class="max-sm:hidden">注销</span></Button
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
  <Teleport to="body">
    <div role="status" aria-live="polite" class="pointer-events-none fixed inset-x-4 bottom-6 z-50 flex justify-center">
      <div v-if="toast" class="flex max-w-full items-center gap-2 rounded-xl border bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg">
        <CircleCheck aria-hidden="true" class="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
        <span class="break-all">{{ toast }}</span>
      </div>
    </div>
  </Teleport>
  <dialog
    ref="dialog"
    class="m-auto w-[min(92vw,460px)] rounded-xl border bg-background p-6 text-foreground shadow-lg backdrop:bg-black/40"
    @cancel="g.busy && $event.preventDefault()"
  >
    <form @submit.prevent="submit">
      <div class="flex justify-between">
        <h2>{{ action === 'remove' ? '注销服务' : '注册服务' }}</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="关闭"
          :disabled="!!g.busy"
          @click="dialog?.close()"
          ><X
        /></Button>
      </div>
      <p v-if="action === 'remove'" class="my-4 break-words leading-6">
        确认从网关配置中移除 <strong>{{ id }}</strong>？所有客户端都将无法再调用它，正在执行的调用会继续完成。重启网关后仍然生效。
      </p>
      <fieldset v-else :disabled="!!g.busy" class="my-4 space-y-3">
        <div class="flex gap-4">
          <label><input type="radio" v-model="action" value="register" /> 新增 HTTP 服务</label>
          <label><input type="radio" v-model="action" value="existing" /> 读取已有配置</label>
        </div>
        <label class="block">服务名
          <input class="my-2 block w-full rounded-md border p-2"
            required v-model.trim="id" pattern="[a-z][a-z0-9\-]{0,30}" placeholder="example" />
        </label>
        <label v-if="action === 'register'" class="block">服务地址
          <input v-model.trim="url" required type="url" placeholder="http://127.0.0.1:8080/mcp"
            class="my-2 block w-full rounded-md border p-2" />
        </label>
        <p class="sub">{{ action === 'register' ? '请只添加可信服务。连接并读取工具成功后，网关会保存配置。' : '读取配置文件中已登记的服务并立即连接。' }}</p>
        <details class="text-sm">
          <summary>如何注册本机 stdio 服务？</summary>
          <p class="sub">在服务的工作目录中运行以下命令，将名称、程序和参数替换为实际值。</p>
          <pre class="rounded-md bg-muted p-3">mv-mcp-center register 服务名 程序 参数…</pre>
        </details>
      </fieldset>
      <p role="alert" class="text-destructive">{{ error }}</p>
      <Button type="submit" class="mt-4 w-full" :disabled="locked"
        :aria-busy="!!g.busy"
        :variant="action === 'remove' ? 'destructive' : 'default'">
        <template v-if="g.busy">
          <LoaderCircle aria-hidden="true" class="motion-safe:animate-spin" />
          {{ action === 'remove' ? '正在注销…' : '正在注册…' }}
        </template>
        <template v-else>
          {{ action === 'remove' ? '确认注销' : action === 'register' ? '连接并注册' : '读取并注册' }}
        </template>
      </Button>
    </form>
  </dialog>
</template>

