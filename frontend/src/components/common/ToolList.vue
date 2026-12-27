<script setup lang="ts">
import type { Tool } from '@/types'
import { gateway } from '@/stores'
import { ChevronRight } from 'lucide-vue-next'
import { ScrollArea } from '@/components/ui'
import { computed, ref } from 'vue'
import CopyButton from './CopyButton.vue'
const props = defineProps<{ tools: Tool[], offline?: boolean }>()
const g = gateway()
const opened = ref('')
const selected = computed(() => props.tools.find((tool) => tool.name === opened.value))

function toggle(event: Event, name: string): void {
  if (event.currentTarget instanceof HTMLDetailsElement && event.currentTarget.open) opened.value = name
  else if (opened.value === name) opened.value = ''
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** Keep compound and referenced constraints available in the original schema. */
const parameters = computed(() => {
  const schema = selected.value?.inputSchema
  const fields = record(schema?.properties) ? schema.properties : {}
  const required = new Set<string>(Array.isArray(schema?.required)
    ? schema.required.filter((key): key is string => typeof key === 'string') : [])
  return [...new Set([...Object.keys(fields), ...required])].map((name) => {
    const field = Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : undefined
    const type = record(field) ? field.type : undefined
    const types = Array.isArray(type) ? type.filter((part) => typeof part === 'string').join(' | ') : type
    return {
      name, required: required.has(name),
      type: typeof types === 'string' && types ? types : '见定义',
      description: record(field) && typeof field.description === 'string' ? field.description : '',
    }
  })
})

/** Render tools/call params only. Never copy defaults, recorded arguments or upstream examples. */
const example = computed(() => {
  const name = selected.value?.name
  if (!name) return null
  const separator = name.indexOf('__')
  const { mode, pins } = g.data.exposure
  const direct = mode === 'native' || (mode === 'hybrid' && pins.includes(name))
  const params = Object.fromEntries(parameters.value.filter((field) => field.required)
    .map((field) => [field.name, '<' + field.type + '>']))
  const request = direct ? { name, arguments: params } : {
    name: 'call_tool',
    arguments: { server_name: name.slice(0, separator), server_service: name.slice(separator + 2), params },
  }
  return {
    mode: direct ? (mode === 'native' ? '原生平铺' : '混合 · 固定工具') : '通用路由',
    text: JSON.stringify(request, null, 2),
  }
})
</script>
<template>
  <details
    v-for="tool in tools"
    :key="tool.name"
    name="service-tools"
    class="group border-b last:border-none"
    @toggle="toggle($event, tool.name)"
  >
    <summary class="flex cursor-pointer gap-3 p-4 hover:bg-muted/50">
      <ChevronRight class="mt-1 size-4 shrink-0 group-open:rotate-90" />
      <div class="min-w-0">
        <code class="break-all font-semibold">{{ g.data.exposure.mode === 'native'
          ? tool.name : tool.name.replace(/^[a-z][a-z0-9-]*__/, '') }}</code>
        <p class="mt-1 line-clamp-2 text-xs leading-5 break-words text-muted-foreground group-open:line-clamp-none">
          {{ tool.description }}
        </p>
      </div>
    </summary>
    <div v-if="opened === tool.name" class="min-w-0 space-y-4 px-4 pb-5 sm:pl-11">
      <div v-if="parameters.length" class="divide-y rounded-lg border">
        <div v-for="field in parameters" :key="field.name" class="px-3 py-2 text-xs leading-5">
          <div class="flex flex-wrap items-baseline gap-x-3 break-all">
            <code class="font-semibold">{{ field.name }}</code>
            <code class="text-muted-foreground">{{ field.type }}</code>
            <span :class="field.required ? 'font-medium text-primary' : 'text-muted-foreground'">
              {{ field.required ? '必填' : '可选' }}
            </span>
          </div>
          <p v-if="field.description" class="mt-1 break-words text-muted-foreground">{{ field.description }}</p>
        </div>
      </div>
      <p v-else class="text-xs text-muted-foreground">未列出顶层参数，详见原始定义。</p>
      <details class="text-xs">
        <summary class="text-muted-foreground hover:text-foreground">原始定义 · JSON Schema</summary>
        <ScrollArea type="auto" class="mt-2 max-h-[min(22rem,36dvh)] rounded-lg bg-muted">
          <pre class="mt-0 p-3 pr-4">{{ JSON.stringify(tool.inputSchema, null, 2) }}</pre>
        </ScrollArea>
      </details>
      <section v-if="example && !offline && g.connected">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-medium">调用模板 · {{ example.mode }}</h3>
          <CopyButton :text="example.text" label="复制模板" :description="'复制 ' + tool.name + ' 调用模板'" />
        </div>
        <ScrollArea type="auto" class="mt-2 max-h-[min(22rem,36dvh)] rounded-lg bg-muted">
          <pre class="mt-0 select-all p-3 pr-4">{{ example.text }}</pre>
        </ScrollArea>
        <p class="mt-2 text-xs leading-5 text-muted-foreground">
          用作 /mcp 的 tools/call 参数。请按定义替换占位符，检查类型和约束后再调用。
        </p>
      </section>
    </div>
  </details>
  <p v-if="!tools.length" class="p-6 text-center text-muted-foreground">
    没有匹配的工具
  </p>
</template>
