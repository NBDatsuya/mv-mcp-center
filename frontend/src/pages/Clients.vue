<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { gateway } from '@/stores'
import { Button } from '@/components/ui'
import { Check, Copy } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'

const g = gateway()
const clients = ['Codex', 'Antigravity', 'DSH', 'Hermes'] as const
const client = ref<(typeof clients)[number]>('Codex')
const snippet = computed(() => ({
  Codex: {
    help: '在 config.toml 追加以下服务，然后重新加载客户端。',
    text: '[mcp_servers.mv_mcp_center]\nurl = "' + g.endpoint + '"',
  },
  Antigravity: {
    help: '在 mcp_config.json 的 mcpServers 对象中添加以下条目。',
    text: '"mv_mcp_center": { "serverUrl": "' + g.endpoint + '" }',
  },
  DSH: {
    help: '打开设置 → MCP → 添加服务器，选择 streamable-http。',
    text: 'serverName: mv_mcp_center\nurl: ' + g.endpoint,
  },
  Hermes: {
    help: '在当前配置的 mcp_servers 下加入以下内容。',
    text: 'mv_mcp_center:\n  url: "' + g.endpoint + '"',
  },
})[client.value])
const feedback = ref<'idle' | 'copied' | 'failed'>('idle')
watch(snippet, () => { feedback.value = 'idle' })

/** Copy the exact text shown in the active tab, including indentation. */
async function copyConfig(): Promise<void> {
  const value = snippet.value
  try {
    await navigator.clipboard.writeText(value.text)
    if (snippet.value === value) feedback.value = 'copied'
  } catch {
    if (snippet.value === value) feedback.value = 'failed'
  }
}
</script>
<template>
  <h1>客户端接入</h1>
  <p class="sub mb-6">Streamable HTTP · 当前 {{ g.data.sessions }} 个会话</p>
  <Endpoint />
  <p class="sub">
    在
    <RouterLink class="underline" to="/settings">设置</RouterLink>
    选择模式。已有配置只需替换 URL 并重新连接一次。
  </p>
  <h2 class="mt-8">手动配置</h2>
  <p class="sub mb-2">网关只监听本机，未启用鉴权。请勿将端口转发到公网。</p>
  <div class="flex flex-wrap gap-4 border-b">
    <button
      v-for="name in clients"
      :key="name"
      :aria-pressed="client === name"
      class="py-3"
      :class="
        client === name
          ? 'border-b-2 border-foreground'
          : 'text-muted-foreground'
      "
      @click="client = name"
    >
      {{ name }}
    </button>
  </div>
  <div class="my-5 rounded-lg border p-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="break-words">{{ snippet.help }}</p>
      <Button variant="outline" size="sm" :disabled="!g.connected || !g.endpoint"
        :aria-label="'复制 ' + client + ' 配置'" @click="copyConfig">
        <Check v-if="feedback === 'copied'" /><Copy v-else />
        <span aria-live="polite">{{ feedback === 'copied' ? '已复制' : '复制配置' }}</span>
      </Button>
    </div>
    <pre class="select-all rounded-lg bg-muted p-4">{{ g.endpoint ? snippet.text : '等待网关连接' }}</pre>
    <p v-if="feedback === 'failed'" role="alert" class="mt-3 text-destructive">
      无法写入剪贴板，请选中上方配置手动复制。
    </p>
  </div>
</template>
