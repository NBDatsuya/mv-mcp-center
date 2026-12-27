<script setup lang="ts">
import type { Tool } from '@/types'
import { gateway } from '@/stores'
import { ChevronRight } from 'lucide-vue-next'
defineProps<{ tools: Tool[] }>()
const g = gateway()
</script>
<template>
  <details
    v-for="tool in tools"
    :key="tool.name"
    name="service-tools"
    class="group border-b last:border-none"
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
    <pre class="mx-4 mb-4 rounded-md bg-muted p-4">{{
      JSON.stringify(tool.inputSchema, null, 2)
    }}</pre>
  </details>
  <p v-if="!tools.length" class="p-6 text-center text-muted-foreground">
    没有匹配的工具
  </p>
</template>
