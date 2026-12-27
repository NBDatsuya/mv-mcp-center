<script setup lang="ts">
import { ArrowUpRight, ExternalLink, PackageOpen, RefreshCw } from 'lucide-vue-next'
import { Button } from '@/components/ui'
import { gateway } from '@/stores'

const g = gateway()
const repository = 'https://github.com/NBDatsuya/mv-mcp-center'
</script>

<template>
  <h1>关于和更新</h1>
  <div class="mt-7 grid divide-y rounded-xl border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
    <section class="min-w-0 p-5 sm:p-7">
      <h2 class="text-xl tracking-tight">Minimum Viable MCP Center</h2>
      <p class="sub">在本机注册一次 MCP 服务，让多个客户端共用一个网关。</p>
      <dl class="my-7 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-4 text-sm">
        <dt class="text-muted-foreground">运行版本</dt>
        <dd class="break-all font-mono">{{ g.connected && g.data.version ? g.data.version : '暂时无法读取' }}</dd>
        <dt class="text-muted-foreground">维护者</dt>
        <dd>NBDatsuya</dd>
        <dt class="text-muted-foreground">项目许可</dt>
        <dd>
          <a :href="repository + '/blob/main/LICENSE'" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-1 hover:underline">
            MITNC-1.0 <ArrowUpRight class="size-4" />
          </a>
        </dd>
      </dl>
      <Button as="a" variant="outline" :href="repository" target="_blank" rel="noopener noreferrer">
        项目仓库 <ExternalLink />
      </Button>
    </section>
    <section class="min-w-0 bg-muted/20 p-5 sm:p-7">
      <h2 class="flex items-center gap-2 text-base"><PackageOpen class="size-5" />版本更新</h2>
      <p class="sub mb-5">在 GitHub 查看发行说明并下载源码。更新前请等待工具调用结束，更新后重启网关。使用 Windows 后台任务时需要重新部署。</p>
      <Button as="a" :href="repository + '/releases'" target="_blank" rel="noopener noreferrer">
        查看发行版本 <ArrowUpRight />
      </Button>
      <div class="mt-7 border-t pt-5">
        <h3 class="flex flex-wrap items-center gap-2 font-medium">
          <RefreshCw class="size-4" />运行中更新内核
          <span class="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">计划中</span>
        </h3>
        <p class="sub">当前版本仅支持手动更新。管理台不会自动下载或替换网关内核。</p>
      </div>
    </section>
  </div>
</template>
