# mv-mcp-center

**Register once. Run one gateway. Use everywhere.**

一次注册，一个网关，各端共享。

mv-mcp-center 是一个本地 MCP 网关和管理台。多个客户端可以通过同一个入口调用工具，用户可以在浏览器中查看和重载已配置的服务。

网关直接复用并适配了 [1MCP v0.41.0](https://github.com/1mcp-app/agent/tree/34440c802872f5f8bc3d6cb05c78e2a382b8ef09) 的 TypeScript 源码，用于进程恢复、配置监听和标签筛选。感谢 Zhipei Xu 和 1MCP 贡献者。各模块的原始路径和改动见[来源清单](./vendor/1mcp/ORIGIN.md)，相关代码沿用 [Apache-2.0](./vendor/1mcp/LICENSE)。管理台的交互设计参考了 MCP Router。

项目基于 Node.js 和 MCP SDK 独立运行，无需安装 1MCP 或 MCP Router。当前版本仅支持 MCP 工具。

## 启动与验证

Windows 上安装 Node.js 22.19 或更高版本和 pnpm 12.6.0 后，双击 start.cmd，保持窗口打开。网关和前端共用一份 pnpm 锁文件。也可在项目根目录运行以下命令。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
pnpm.cmd test
pnpm.cmd run build
pnpm.cmd start
```

- 管理页 http://127.0.0.1:3717/
- Streamable HTTP 入口 http://127.0.0.1:3717/mcp
- 端口由 MV_MCP_CENTER_PORT 指定，默认 3717。Ctrl+C 关闭。
- 首次启动复制 mv-mcp-center.example.json 为 mv-mcp-center.local.json。默认只有 clock，含 now 与 format 两个工具。工具名形如 clock__now。

## 接入服务

在 mv-mcp-center.local.json 的 servers 内登记可信服务。重启会读取全部条目。运行中可以在管理页点「注册」输入新增的服务名，也可以选中已有服务点「重载服务」。默认关闭自动监听，删除条目后需重启。相对路径基于配置所在目录。

```json
{
  "servers": {
    "clock": {"command": "node", "args": ["examples/clock.js"]},
    "local": {"url": "http://127.0.0.1:8080/mcp"}
  }
}
```

示例中的 local 需要用户自行提供上游。stdio 支持 command、args、cwd。HTTP 上游需自行启动。不要指向 mv-mcp-center 自己，也不要把包含相同写入工具的两套网关同时接入日常会话。

## 单服务更新

点击重载会启动候选连接，读取所有分页的工具定义，对比新增、删除与变化的工具。候选可用才切换，旧连接等待进行中的调用结束。失败保留原连接。客户端可接收 tools/list_changed，缓存旧参数的客户端可能仍需重连。

仅对允许并行启动的服务使用此操作。独占端口、设备或数据库的服务可能无法同时启动两个实例。HTTP 重载只重新连接和发现工具，不会重启外部 HTTP 进程。mv-mcp-center 不自动重试写操作。

## 使用边界

首版仅在回环地址监听，未实现账户、按应用授权或密钥存储。本机其他程序可以调用工具、查看定义、请求重载。不要转发端口。暂不接入私人数据库、不可逆写入工具或生产凭据。客户端共享同一份工具和上游连接，不提供跨用户隔离。stdio 子进程默认只继承 SDK 允许的环境项。

工具名采用服务名加双下划线，完整名称限 64 个字符。现有 1MCP 的命名和项目提示词需要在迁移前对照。当前没有持久化会话或 HTTP 上游自动恢复。

## 配置监听、恢复与标签筛选

[配置示例](./mv-mcp-center.example.json) 展示了以下选项。

- 在启动前将顶层 `watchConfig` 设为 `true`，保存配置后网关会自动新增、替换或移除服务。配置解析失败时沿用上次配置。单个服务替换失败时保留其旧连接，其他服务仍可更新。仅对可信配置开启此功能，修改启动命令会触发本机执行。
- stdio 服务可开启 `restartOnExit`（默认关闭）。连接成功后若进程退出，网关按 `restartDelay` 指定的毫秒数开始退避重连，达到 `maxRestarts` 后停止。不会重放工具调用。
- 服务的 `tags` 配合顶层 `presets` 使用。示例中的 `/mcp/router?preset=demo` 只列出并调用同时具有 local 和 readonly 标签的服务。原生和混合入口也支持相同参数。客户端可直接访问无筛选入口，标签筛选不能用于授权。

## 下一步

OAuth、客户端授权、会话恢复、配置迁移与 Windows 发行的实施顺序和验收条件见 [ROADMAP](./ROADMAP.md)。

## 工程入口

- src/catalog.js 负责上游连接、工具命名、转发和重载。
- src/gateway.js 负责 HTTP 会话及管理页接口。
- public/ 包含本机管理页。
- test/gateway.test.js 验证双客户端并发、错误回退、定义变更、HTTP 上游和跨来源请求限制。

## 致谢（Acknowledgements）

感谢以下项目的作者和贡献者。

- [1MCP](https://github.com/1mcp-app/agent) 提供了本项目直接移植的 stdio 进程恢复、配置监听、监听路径处理、标签查询解析与求值模块。版本为 v0.41.0，详见[源文件与改动清单](./vendor/1mcp/ORIGIN.md)。
- [MCP Router](https://github.com/mcp-router/mcp-router) 为管理台的功能组织和交互设计提供了参考。NBDatsuya 参考其源码自行搭建了管理台。[MCP Router 许可条款](https://github.com/mcp-router/mcp-router/blob/main/LICENSE.md)
- [shadcn-vue](https://github.com/unovue/shadcn-vue) 提供了管理台使用的 Button、ScrollArea 和 ScrollBar 组件。[MIT 许可证](https://github.com/unovue/shadcn-vue/blob/dev/LICENSE)

## 许可证

除 vendor/1mcp 外，NBDatsuya 的原创部分采用 [MIT + NO CLAUDE License（MITNC-1.0）](https://github.com/the-shop/mitnc)。该许可允许符合条件的第三方商用，对 Anthropic 等许可中列明的排除方设有限制。

shadcn-vue 组件中的原始代码适用 MIT 许可。[vendor/1mcp](./vendor/1mcp) 下的代码及其改动适用 [Apache-2.0](./vendor/1mcp/LICENSE)，不受 MITNC 附加限制。完整条款见 [LICENSE](./LICENSE)。
