<script setup lang="ts">
import CopyButton from './CopyButton.vue'
import { gateway } from '@/stores'
const store = gateway()
</script>
<template>
  <div class="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
    <code class="min-w-0 select-all break-all text-xs">{{ store.endpoint || '等待网关连接' }}</code>
    <CopyButton class="ml-auto" :text="store.endpoint" label="复制地址" :disabled="!store.connected" />
  </div>
</template>
