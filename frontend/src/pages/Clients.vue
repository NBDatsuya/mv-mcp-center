<script setup lang="ts">
import { Endpoint } from '@/components/common'
import { gateway } from '@/stores'
import { ref } from 'vue'
const g = gateway(),
  client = ref('Codex')
const example = JSON.stringify(
  { server_name: 'clock', server_service: 'now', params: {} },
  null,
  2,
)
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
  <div
    v-if="g.endpoint && g.endpoint !== g.data.endpoint"
    class="my-4 rounded-lg border p-4"
  >
    <h2>通用调用</h2>
    <p>
      list_servers 查看服务，list_tools 查询当前参数，再用 call_tool
      调用。下方为时钟示例。
    </p>
    <pre>{{ example }}</pre>
  </div>
  <h2 class="mt-8">手动配置</h2>
  <div class="flex flex-wrap gap-4 border-b">
    <button
      v-for="name in ['Codex', 'Antigravity', 'DSH', 'Hermes']"
      :key="name"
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
    <template v-if="client === 'Codex'"
      >在 config.toml 追加以下服务，然后重新加载客户端。
      <pre>
[mcp_servers.mv_mcp_center]
url = "{{ g.endpoint }}"</pre>
    </template>
    <template v-else-if="client === 'Antigravity'"
      >在 mcp_config.json 的 mcpServers 对象中添加以下条目。
      <pre>"mv_mcp_center": { "serverUrl": "{{ g.endpoint }}" }</pre>
    </template>
    <template v-else-if="client === 'Hermes'"
      >在当前配置的 mcp_servers 下加入以下内容。
      <pre>
mv_mcp_center:
  url: "{{ g.endpoint }}"</pre>
    </template>
    <template v-else
      >打开设置 → MCP → 添加服务器，选择 streamable-http。
      <pre>
serverName: mv_mcp_center
url: {{ g.endpoint }}</pre>
    </template>
  </div>
  <p class="sub">网关只监听本机，未启用鉴权。请勿将端口转发到公网。</p>
</template>
