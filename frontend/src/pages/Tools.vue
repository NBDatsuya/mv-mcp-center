<script setup lang="ts">
import { computed, ref } from 'vue'
import { ToolList } from '@/components/common'
import { gateway } from '@/stores'
const g = gateway(),
  q = ref('')
const tools = computed(() =>
  g.online
    .flatMap((s) => s.tools)
    .filter((t) =>
      (t.name + ' ' + (t.description ?? ''))
        .toLowerCase()
        .includes(q.value.trim().toLowerCase()),
    ),
)
</script>
<template>
  <h1>工具目录</h1>
  <p class="sub">展开工具查看输入参数。共 {{ tools.length }} 个匹配项。</p>
  <input
    type="search"
    v-model="q"
    placeholder="搜索工具名或描述"
    class="my-5 w-full rounded-lg border p-2.5"
  />
  <div class="rounded-xl border"><ToolList :tools="tools" /></div>
</template>
