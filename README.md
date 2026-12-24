# mv-mcp-center

**Minimum Viable MCP Center**

**Register once. Run one gateway. Use everywhere.**

一次注册，一个网关，各端共享。

`mv-mcp-center` 中的 **MV** 取自 **Minimum Viable Product（MVP，最小可行产品）** 的前两个词。这个项目先解决多端重复配置的问题。无论同一台电脑上有几个 AI 客户端，每项 MCP 服务都只需在网关里配置一次。

例如，把 `clock` 登记在本地网关里，再把两个客户端都接到 `http://127.0.0.1:3717/mcp`。它们就能共用同一个时钟服务。以后要改启动参数，只需改网关里的一份配置，再到管理台重载该服务。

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

## 查找工具

连接 `/mcp/router` 或混合入口（例如 `/mcp/hybrid/clock__now`），调用 `list_servers` 查看服务名，再调用 `list_tools`。只传 `server_name` 时，网关仍返回该服务全部可见工具的完整定义。

想先看有哪些工具，可以给 `list_tools` 传以下参数。

```json
{"server_name":"clock","summary":true,"limit":1}
```

示例服务有两个工具。第一页返回一项，`totalTools` 为 2。若 `hasMore` 为真，保留原参数，把返回的 `nextCursor` 作为 `cursor` 传给下一次调用。收到 `INVALID_CURSOR` 时去掉游标，从第一页重新查。页大小 `limit` 为 1 到 5000 的整数，使用游标时必须提供。

| 想查什么 | 在 `server_name` 之外传入的参数 |
| --- | --- |
| 名称或描述包含 `iso` 的工具，忽略大小写 | `"keyword":"iso"` |
| 名称或描述以 `for` 开头的工具 | `"keyword":"for*","glob":true` |
| 只看工具名、必填和可选参数数量 | `"summary":true` |
| 查看 `format` 的完整参数定义 | `"keyword":"format"`，省略 `summary` |

通配符模式匹配完整名称或整段描述。去除首尾空白后，模式长度为 1 到 256 个 UTF-16 代码单元。`*` 匹配任意数量的字符，`?` 匹配一个字符。摘要中的 `requiredArgs` 和 `optionalArgs` 只统计顶层字段。上述选项只影响路由工具 `list_tools`，原生 `tools/list` 保持原有行为。

## 单服务更新

点击重载会启动候选连接，读取所有分页的工具定义，对比新增、删除与变化的工具。候选可用才切换，旧连接等待进行中的调用结束。失败保留原连接。客户端可接收 tools/list_changed，缓存旧参数的客户端可能仍需重连。

仅对允许并行启动的服务使用此操作。独占端口、设备或数据库的服务可能无法同时启动两个实例。HTTP 重载只重新连接和发现工具，不会重启外部 HTTP 进程。mv-mcp-center 不自动重试写操作。

## 使用边界

首版仅在回环地址监听，未实现账户、按应用授权或密钥存储。本机其他程序可以调用工具、查看定义、请求重载。不要转发端口。暂不接入私人数据库、不可逆写入工具或生产凭据。客户端共享同一份工具和上游连接，不提供跨用户隔离。stdio 子进程默认只继承 SDK 允许的环境项。

工具名采用服务名加双下划线，完整名称限 64 个字符。现有 1MCP 的命名和项目提示词需要在迁移前对照。当前没有持久化会话或 HTTP 上游自动恢复。

## 配置监听、恢复与标签筛选

[配置示例](./mv-mcp-center.example.json) 展示了以下选项。

- 在启动前将顶层 `watchConfig` 设为 `true`，保存配置后网关会自动新增、替换或移除服务。配置解析失败时沿用上次配置。单个服务替换失败时保留其旧连接，其他服务仍可更新。仅对可信配置开启此功能，修改启动命令会触发本机执行。
- stdio 服务的 `restartOnExit` 默认关闭。开启后，已连接的服务进程若意外退出，网关会尝试重新启动它。首次等待时间由 `restartDelay` 指定（毫秒），连续失败时逐步延长，最多尝试 `maxRestarts` 次。网关不会自动重试中断的工具调用。
- 服务的 `tags` 配合顶层 `presets` 使用。示例中的 `/mcp/router?preset=demo` 只列出并调用同时具有 local 和 readonly 标签的服务。原生和混合入口也支持相同参数。客户端可直接访问无筛选入口，标签筛选不能用于授权。

## 下一步

哪些模块已接入网关、哪些只通过了独立测试，以及授权、工具分页、配置迁移和发行计划，见 [ROADMAP.md](./ROADMAP.md)。

## 工程入口

- src/catalog.js 负责上游连接、工具命名、转发和重载。
- src/gateway.js 负责 HTTP 会话及管理页接口。
- `frontend/` 包含 Vue 管理台。没有前端构建产物时，网关使用 `public/` 下的管理页。
- test/gateway.test.js 验证双客户端并发、错误回退、定义变更、HTTP 上游和跨来源请求限制。

## 致谢（Acknowledgements）

NBDatsuya 负责工具整合与适配。感谢以下项目的作者和贡献者。

- [1MCP](https://github.com/1mcp-app/agent) 还提供了工具搜索、参数计数和清单分页的实现，已用于 `list_tools`。OAuth 授权上下文和错误诊断目前只通过了独立测试，尚未接入网关。
- [MCP Router](https://github.com/mcp-router/mcp-router) 的源码为管理台的功能组织和交互设计提供了参考。[MCP Router 许可条款](https://github.com/mcp-router/mcp-router/blob/main/LICENSE.md)
- [shadcn-vue](https://github.com/unovue/shadcn-vue) 提供了管理台使用的 Button、ScrollArea 和 ScrollBar 组件。[MIT 许可证](https://github.com/unovue/shadcn-vue/blob/dev/LICENSE)

## 许可证

本项目的整合代码适用 [LICENSE](./LICENSE) 中的 MITNC-1.0 条款。上游代码和资源沿用各自的许可，MITNC-1.0 的附加限制不适用于这些材料。

- 1MCP 移植代码、适配改动及[清单中标明的测试代码](./vendor/1mcp/ORIGIN.md)适用 [Apache-2.0](./vendor/1mcp/LICENSE)。
- shadcn-vue 组件中的上游代码适用 [MIT 许可](./LICENSE)。
- Inter 字体由 The Inter Project Authors 提供，适用 [SIL Open Font License 1.1](./frontend/public/fonts/Inter-LICENSE.txt)。
