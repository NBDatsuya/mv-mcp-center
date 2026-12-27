<script setup lang="ts">
import { ref, watch } from 'vue'
import { useTimeoutFn } from '@vueuse/core'
import { Check, Copy, LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import { Button } from '@/components/ui'

const props = defineProps<{ text: string, label: string, description?: string, disabled?: boolean }>()
const feedback = ref<'idle' | 'pending' | 'success' | 'failed'>('idle')
const FEEDBACK_MS = 3000
const { start, stop } = useTimeoutFn(() => { feedback.value = 'idle' }, FEEDBACK_MS, { immediate: false })
let sequence = 0
watch(() => [props.text, props.disabled], () => {
  sequence++
  stop()
  feedback.value = 'idle'
})

/** Ignore a delayed permission response if the selected snippet changed. */
async function copy(): Promise<void> {
  const attempt = ++sequence
  stop()
  feedback.value = 'pending'
  try {
    await navigator.clipboard.writeText(props.text)
    if (attempt === sequence) feedback.value = 'success'
  } catch {
    if (attempt === sequence) feedback.value = 'failed'
  }
  if (attempt === sequence) start()
}
</script>

<template>
  <Button variant="outline" size="sm" type="button" class="w-28 transition-colors"
    :disabled="disabled || !text || feedback === 'pending'"
    :aria-label="description || label"
    :title="feedback === 'failed' ? '剪贴板不可用，请选中文本手动复制' : description"
    @click="copy">
    <Check v-if="feedback === 'success'" class="text-primary" />
    <LoaderCircle v-else-if="feedback === 'pending'" class="motion-safe:animate-spin" />
    <TriangleAlert v-else-if="feedback === 'failed'" class="text-destructive" />
    <Copy v-else />
    <span aria-live="polite">{{ feedback === 'success' ? '已复制' : feedback === 'failed'
      ? '请手动复制' : feedback === 'pending' ? '复制中' : label }}</span>
  </Button>
</template>
