<script setup lang="ts">
import { CopyButton, Endpoint } from '@/components/common'
import { ScrollArea } from '@/components/ui'
import { gateway } from '@/stores'
import { computed, ref } from 'vue'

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
</script>
<template>
  <h1>客户端接入</h1>
  <p class="sub mb-6">Streamable HTTP · {{ g.connected ? g.data.sessions + ' 个会话' : '会话数未知' }}</p>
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
      class="border-b-2 py-3"
      :class="
        client === name
          ? 'border-foreground'
          : 'border-transparent text-muted-foreground'
      "
      @click="client = name"
    >
      {{ name }}
    </button>
  </div>
  <div class="my-5 rounded-lg border p-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="break-words">{{ snippet.help }}</p>
      <CopyButton :text="snippet.text" label="复制配置" :description="'复制 ' + client + ' 配置'"
        :disabled="!g.connected || !g.endpoint" />
    </div>
    <ScrollArea type="auto" class="mt-4 max-h-[min(22rem,36dvh)] rounded-lg bg-muted">
      <pre class="mt-0 select-all p-4">{{ g.endpoint ? snippet.text : '等待网关连接' }}</pre>
    </ScrollArea>
  </div>
</template>
