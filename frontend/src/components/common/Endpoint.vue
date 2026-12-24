<script setup lang="ts">
import { useClipboard } from '@vueuse/core'
import { Copy, Check } from 'lucide-vue-next'
import { Button } from '@/components/ui'
import { gateway } from '@/stores'
const store = gateway(),
  { copy, copied } = useClipboard({ legacy: true })
</script>
<template>
  <div class="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
    <code class="break-all text-xs">{{ store.endpoint }}</code><Button
      class="ml-auto"
      size="sm"
      variant="ghost"
      :disabled="!store.connected"
      @click="copy(store.endpoint)"
      ><Check v-if="copied" /><Copy v-else />{{
        copied ? '已复制' : '复制'
      }}</Button
    >
  </div>
</template>
