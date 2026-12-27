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
import type { ParameterChange, Service } from '@/types'
const g = gateway(),
  q = ref(''),
  filter = ref('全部'),
  expanded = ref(''),
  dialog = ref<HTMLDialogElement>(),
  id = ref(''),
  url = ref(''),
  action = ref<'register' | 'existing' | 'remove'>('register'),
  error = ref(''),
  failedRow = ref('')
const locked = computed(() => !!g.busy || !g.connected || g.data.starting)
const toast = ref('')
const TOAST_DURATION_MS = 3500
const { start: dismissLater, stop: cancelDismiss } = useTimeoutFn(
  () => { toast.value = '' },
  TOAST_DURATION_MS,
  { immediate: false },
)
const phases = {
  connecting: '正在连接',
  discovering: '正在读取工具',
  publishing: '正在切换目录',
  cleanup: '已切换，正在清理旧连接',
}
function status(service: Service): string {
  if (!g.connected) return '状态未知'
  if (service.failed) return service.online ? '保留旧版' : '加载失败'
  return service.online ? '在线' : '离线'
}
function reloading(id: string): boolean {
  return g.busy?.id === id && g.busy.action === 'reload'
}
function activity(s: Service): string {
  if (!g.connected) return '调用状态未知'
  const counts = []
  if (s.calls) counts.push(s.calls + ' 个调用执行中')
  if (s.previousCalls) counts.push('旧连接 ' + s.previousCalls + ' 个调用执行中')
  return counts.join(' · ') || '暂无调用'
}
function progressText(s: Service): string {
  if (!s.progress) return ''
  return phases[s.progress.phase] +
    (s.progress.phase === 'discovering' ? ' · 已读取 ' + s.progress.pages + ' 页' : '')
}
function method(name: string): string {
  return g.data.exposure.mode === 'native' ? name : name.slice(name.indexOf('__') + 2)
}
function changeLabel(field: ParameterChange): string {
  if (field.change === 'removed') return '移除参数'
  if (field.change === 'added') return field.required ? '新增必填' : '新增可选'
  const changes = []
  if (field.change === 'changed') changes.push('定义变化')
  if (field.required !== field.wasRequired) changes.push(field.required ? '改为必填' : '改为可选')
  return changes.join('、')
}
function success(message: string): void {
  cancelDismiss()
  toast.value = message
  dismissLater()
}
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
  failedRow.value = ''
  if (adding && g.data.servers.some((s) => s.id === name)) {
    error.value = '此服务已经注册，请直接重载。'
    return
  }
  try {
    if (!adding) {
      const delta = await g.load(name)
      success(name + ' 重载成功 · 新增 ' + delta.added.length + ' · 修改 ' +
        delta.changed.length + ' · 移除 ' + delta.removed.length)
      return
    }
    if (action.value === 'existing') await g.load(name, true)
    else await g.changeService(name, { id: name, url: url.value })
    q.value = ''
    filter.value = '全部'
    expanded.value = name
    dialog.value?.close()
    success(name + ' 注册成功')
  } catch (e) {
    if (!adding) failedRow.value = name
    error.value = e instanceof Error ? e.message : '加载失败'
  }
}
function openRegistration(name = ''): void {
  toast.value = ''
  error.value = ''
  failedRow.value = ''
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
    success(id.value + ' 已注销')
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
        <template v-if="g.connected">{{ g.online.length }} 个服务在线 · {{ g.tools }} 个工具 · {{ g.calls }} 个调用执行中</template>
        <template v-else>无法确认服务状态</template>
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
  <ScrollArea type="auto" class="@container rounded-xl border shadow-xs lg:max-h-[max(24rem,calc(100dvh-24rem))]">
    <article v-for="s in list" :key="s.id" class="border-b last:border-none">
      <div class="flex items-center gap-1 p-3 @2xl:gap-4 @2xl:p-5">
        <button
          class="flex min-w-0 flex-1 items-center gap-3 text-left"
          :aria-expanded="expanded === s.id"
          @click="expanded = expanded === s.id ? '' : s.id"
        >
          <span
            class="hidden size-10 shrink-0 place-items-center rounded-lg border bg-muted/60 @2xl:grid"
            ><component
              :is="s.transport === 'HTTP' ? Globe : Terminal"
              class="size-5"
          /></span>
          <span class="min-w-0"
            ><strong class="block truncate text-base">{{ s.id }}</strong
            ><span class="block truncate text-xs text-muted-foreground">
              <span v-if="s.progress && g.connected" class="text-primary" role="status"
                :title="progressText(s)">{{ progressText(s) }}</span>
              <template v-else>
                {{ s.transport }} · {{ s.tools.length }} 个工具
                <template v-if="s.serverVersion"> · 上游 {{ s.serverVersion }}</template>
              </template>
            </span>
            <span class="block truncate text-xs tabular-nums @3xl:hidden" :title="activity(s)"
              :class="g.connected && (s.calls || s.previousCalls) ? 'text-primary' : 'text-muted-foreground'">
              {{ activity(s) }}
            </span>
          </span>
        </button>
        <span class="hidden shrink-0 text-right text-xs tabular-nums @3xl:block"
          :class="g.connected && (s.calls || s.previousCalls) ? 'text-primary' : 'text-muted-foreground'">
          {{ activity(s) }}
        </span>
        <span class="hidden text-right text-xs leading-5 text-muted-foreground tabular-nums @2xl:block">
          <span v-if="s.revision" class="block">目录 #{{ s.revision }}</span>
          {{ s.updated ? new Date(s.updated).toLocaleTimeString() + ' 加载' : '未加载' }}
        </span>
        <span
          class="shrink-0 rounded-full px-2 py-1 text-xs"
          :class="
            !g.connected ? 'bg-muted text-muted-foreground' : s.online && !s.failed
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'bg-orange-500/10 text-orange-700 dark:text-orange-300'
          "
          >{{ status(s) }}</span>
        <Button
          size="sm"
          variant="outline"
          :disabled="locked || !!s.progress"
          :aria-busy="reloading(s.id) || !!s.progress"
          class="w-8 transition-colors @2xl:w-20"
          @click="load(s.id)"
          :aria-label="'重载 ' + s.id"
          ><RefreshCw :class="{ 'motion-safe:animate-spin': reloading(s.id) || (g.connected && !!s.progress) }" /><span
            class="hidden @2xl:inline"
            >重载</span
          ></Button
        >
        <Button
          size="sm"
          variant="ghost"
          class="w-8 text-destructive transition-colors @2xl:w-20"
          :disabled="locked || !!s.progress"
          :aria-label="'注销 ' + s.id"
          @click="openRegistration(s.id)"
          ><Trash2 /><span class="hidden @2xl:inline">注销</span></Button
        >
        <Button
          size="icon"
          variant="ghost"
          :aria-expanded="expanded === s.id"
          :aria-label="(expanded === s.id ? '收起 ' : '展开 ') + s.id + ' 详情'"
          @click="expanded = expanded === s.id ? '' : s.id"
          ><ChevronDown :class="{ 'rotate-180': expanded === s.id }"
        /></Button>
      </div>
      <p v-if="failedRow === s.id && error" role="alert" class="px-4 pb-3 text-sm text-destructive">{{ error }}</p>
      <ScrollArea v-if="expanded === s.id" as="section" type="auto"
        :aria-label="s.id + ' 详情'" class="max-h-[60dvh] border-t bg-muted/20 lg:mr-3 lg:max-h-[45dvh]">
        <div v-if="s.updated" class="border-b px-4 py-3 text-xs leading-6">
          <p class="break-all text-muted-foreground">
            {{ s.online && g.connected ? '当前目录' : '上次加载' }} #{{ s.revision ?? '—' }}
            · {{ s.serverVersion ? '上游 ' + s.serverVersion : '上游版本未知' }}
            · {{ new Date(s.updated).toLocaleString() }}
          </p>
          <p v-if="g.connected && s.failed && s.online" class="text-amber-700 dark:text-amber-300">
            最近一次加载失败，继续使用目录 #{{ s.revision }}。
          </p>
          <p v-if="s.calls || s.previousCalls" class="text-primary">{{ activity(s) }}</p>
          <div v-if="s.delta && (s.revision ?? 0) > 1" class="mt-1 space-y-1 break-all">
            <h3 class="font-medium">上次成功重载 · 新增 {{ s.delta.added.length }} · 修改 {{ s.delta.changed.length }} · 移除 {{ s.delta.removed.length }}</h3>
            <p v-if="s.delta.added.length"><span class="mr-2 text-primary">新增</span>{{ s.delta.added.map(method).join('、') }}</p>
            <p v-if="s.delta.removed.length"><span class="mr-2 text-destructive">移除</span>{{ s.delta.removed.map(method).join('、') }}</p>
            <div v-for="name in s.delta.changed" :key="name">
              <span class="mr-2 text-muted-foreground">修改</span><code>{{ method(name) }}</code>
              <span v-for="field in s.parameterChanges?.[name]?.changes" :key="field.name" class="ml-3 inline-block max-w-full">
                {{ changeLabel(field) }} <code>{{ field.name }}</code>
              </span>
              <span v-if="s.parameterChanges?.[name]?.rulesChanged" class="ml-3">输入规则变化</span>
            </div>
          </div>
        </div>
        <ToolList :tools="s.tools" :offline="!s.online" />
      </ScrollArea>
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
  </ScrollArea>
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
    class="m-auto max-h-none w-[min(92vw,460px)] overflow-hidden rounded-xl border bg-background p-0 text-foreground shadow-lg backdrop:bg-black/40"
    @cancel="g.busy && $event.preventDefault()"
  >
    <ScrollArea type="auto" class="max-h-[calc(100dvh-3rem)]">
    <form class="p-6" @submit.prevent="submit">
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
    </ScrollArea>
  </dialog>
</template>

