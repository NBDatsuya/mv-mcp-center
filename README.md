# Minimum Viable MCP Center

[简体中文](./README.md) · [English](./docs/readme/en.md) · [Русский](./docs/readme/ru.md) · [Srpskohrvatski](./docs/readme/sh.md)

> **Register once. Run one gateway. Use everywhere.**

一次注册，一个网关，各端共享。

## 目录

- [§0. 项目简介](#0-项目简介)
- [§1. 快速开始](#1-快速开始)
  - [1.1 环境要求](#11-环境要求)
  - [1.2 本地启动与验证](#12-本地启动与验证)
  - [1.3 Windows 部署与卸载](#13-windows-部署与卸载)
  - [1.4 CLI 命令](#14-cli-命令)
- [§2. 客户端接入](#2-客户端接入)
  - [2.1 统一入口](#21-统一入口)
  - [2.2 路由、原生与混合模式](#22-路由原生与混合模式)
  - [2.3 工具固定与模式切换](#23-工具固定与模式切换)
- [§3. 服务配置与管理](#3-服务配置与管理)
  - [3.1 注册服务](#31-注册服务)
  - [3.2 单服务重载](#32-单服务重载)
  - [3.3 配置监听与进程恢复](#33-配置监听与进程恢复)
  - [3.4 标签筛选](#34-标签筛选)
- [§4. 工具发现与调用](#4-工具发现与调用)
  - [4.1 路由工具](#41-路由工具)
  - [4.2 搜索、摘要与分页](#42-搜索摘要与分页)
  - [4.3 工具调用示例](#43-工具调用示例)
- [§5. 使用边界与安全限制](#5-使用边界与安全限制)
- [§6. 工程结构与开发验证](#6-工程结构与开发验证)
- [§7. 后续计划](#7-后续计划)
- [§8. 致谢（Acknowledgements）](#8-致谢acknowledgements)
- [§9. 许可证](#9-许可证)

## §0. 项目简介

`mv-mcp-center` 中的 **MV** 取自 **Minimum Viable Product（MVP，最小可行产品）** 的前两个词。这个项目先解决多端重复配置的问题。无论同一台电脑上有几个 AI 客户端，每项 MCP 服务都只需在网关里配置一次。

例如，把 `clock` 登记在本地网关里，再把两个客户端都接到 `http://127.0.0.1:3717/mcp`。它们就能共用同一个时钟服务。以后要改启动参数，只需改网关里的一份配置，再到管理台重载该服务。

网关直接复用并适配了 [1MCP v0.41.0](https://github.com/1mcp-app/agent/tree/34440c802872f5f8bc3d6cb05c78e2a382b8ef09) 的 TypeScript 源码，用于进程恢复、配置监听和标签筛选。感谢 Zhipei Xu 和 1MCP 贡献者。各模块的原始路径和改动见[来源清单](./vendor/1mcp/ORIGIN.md)，相关代码沿用 [Apache-2.0](./vendor/1mcp/LICENSE)。管理台的交互设计参考了 MCP Router。

项目基于 Node.js 和 MCP SDK 独立运行，无需安装 1MCP 或 MCP Router。当前版本仅支持 MCP 工具。

## §1. 快速开始

### 1.1 环境要求

准备 Node.js 22.19 或更高版本和 pnpm 12.6.0。网关和 Vue 管理台共用一份 pnpm 锁文件。Windows 后台部署还需要 PowerShell 7 和 npm。

### 1.2 本地启动与验证

在 Windows 上双击 [start.cmd](./start.cmd)，保持窗口打开。脚本会按需安装依赖，在缺少前端构建产物时构建管理台。也可以在项目根目录手动运行以下命令。

```powershell
pnpm.cmd install --frozen-lockfile --ignore-scripts
pnpm.cmd test
pnpm.cmd run build
pnpm.cmd start
```

首次启动时，网关将[配置示例](./mv-mcp-center.example.json)复制为 `mv-mcp-center.local.json`，已有文件会保留。打开[管理台](http://127.0.0.1:3717/)，确认 `clock` 在线，提供 `now` 和 `format` 两个工具。客户端接入后，按 [§4.3](#43-工具调用示例) 验证调用。

手动启动时可用 `MV_MCP_CENTER_PORT` 更改默认端口 `3717`，或用 `MV_MCP_CENTER_CONFIG` 指定已有配置文件。指定配置后不会自动复制示例。关闭浏览器不影响网关运行，在终端按 Ctrl+C 可停止网关。

### 1.3 Windows 部署与卸载

完成本地安装和首次启动后，先停止前台网关，腾出端口 `3717`。在项目根目录运行以下命令，后续更新也用同一条命令。

```powershell
pnpm.cmd run deploy
```

[部署脚本](./scripts/deploy.ps1)会构建管理台，用 pnpm 缓存离线安装生产依赖，将运行文件放到 `%LOCALAPPDATA%\mv-mcp-center\runtime`，并通过 npm 全局安装 CLI。脚本会立即启动当前用户的计划任务，以后每次登录时自动启动网关。

后台任务使用端口 `3717`，仍读取原项目的 `mv-mcp-center.local.json`。请保留项目目录和配置引用的文件。移动项目后，在新位置重新部署。

如需卸载，在项目根目录运行以下命令。脚本会停止并注销计划任务、卸载全局 CLI，删除运行目录及日志，保留原项目和本地配置。

```powershell
pwsh.exe -NoProfile -File .\scripts\uninstall.ps1
```

### 1.4 CLI 命令

| 部署后可用的命令 | 作用 |
| --- | --- |
| `mv-mcp-center status` | 查看计划任务状态，省略子命令时默认执行 |
| `mv-mcp-center start` | 启动后台网关 |
| `mv-mcp-center stop` | 停止后台网关 |
| `mv-mcp-center restart` | 重启后台网关 |
| `mv-mcp-center open` | 打开管理台 |

## §2. 客户端接入

### 2.1 统一入口

在支持 Streamable HTTP 的 MCP 客户端中添加服务，地址填 `http://127.0.0.1:3717/mcp`。多个客户端可以共用这个地址，各自建立会话，共享上游连接。浏览器访问根路径 `/` 打开管理台。

### 2.2 路由、原生与混合模式

在管理台的「设置」中选择「全局工具暴露模式」。下表以只有示例服务 `clock` 在线时为例。

| 模式 | 客户端能直接看到的工具 |
| --- | --- |
| 通用路由 `router`（默认） | `list_servers`、`list_tools`、`call_tool` |
| 原生平铺 `native` | 全部可用工具，即 `clock__now` 和 `clock__format` |
| 混合 `hybrid` | 三个路由工具，加上勾选的工具，例如 `clock__now` |

### 2.3 工具固定与模式切换

选择「混合」后，勾选希望直接调用的工具。其余工具仍可通过 `call_tool` 调用。清空选择后只显示三个路由工具。

网关保存模式和勾选项，重启后继续使用。更改会影响所有使用 `/mcp` 的客户端，包括已连接的会话。若工具列表未刷新，请重新连接客户端。

需要让某个客户端独立于全局设置时，可以改用以下路径。

- `/mcp/router` 始终使用通用路由。
- `/mcp/hybrid/clock__now,clock__format` 始终使用混合模式，路径中用逗号分隔要直接显示的完整工具名。

## §3. 服务配置与管理

### 3.1 注册服务

在 `mv-mcp-center.local.json` 的 `servers` 中登记可信服务。相对路径以配置文件所在目录为准。保存后，在管理台点击「注册服务」，输入新增的服务名，再点击「读取并注册」。重启网关会重新读取全部条目。默认关闭配置监听，此时删除条目后需要重启网关。

```json
{
  "servers": {
    "clock": {"command": "node", "args": ["examples/clock.js"]},
    "local": {"url": "http://127.0.0.1:8080/mcp"}
  }
}
```

示例中的 local 需要用户自行提供上游。stdio 支持 command、args、cwd。HTTP 上游需自行启动。不要指向 mv-mcp-center 自己，也不要把包含相同写入工具的两套网关同时接入日常会话。

### 3.2 单服务重载

在管理台点击「重载」后，网关会启动候选连接，读取所有分页的工具定义，对比新增、删除与变化的工具。候选可用才切换，旧连接等待进行中的调用结束。失败保留原连接。客户端可接收 `notifications/tools/list_changed`，缓存旧参数的客户端可能仍需重连。

仅对允许并行启动的服务使用此操作。独占端口、设备或数据库的服务可能无法同时启动两个实例。HTTP 重载只重新连接和发现工具，不会重启外部 HTTP 进程。mv-mcp-center 不自动重试写操作。

### 3.3 配置监听与进程恢复

[配置示例](./mv-mcp-center.example.json) 展示了以下选项。

- 在启动前将顶层 `watchConfig` 设为 `true`，保存配置后网关会自动新增、替换或移除服务。配置解析失败时沿用上次配置。单个服务替换失败时保留其旧连接，其他服务仍可更新。仅对可信配置开启此功能，修改启动命令会触发本机执行。
- stdio 服务的 `restartOnExit` 默认关闭，示例中的 `clock` 已显式开启。开启后，已连接的服务进程若意外退出，网关会尝试重新启动它。首次等待时间由 `restartDelay` 指定（毫秒），连续失败时逐步延长，最多尝试 `maxRestarts` 次。网关不会自动重试中断的工具调用。

### 3.4 标签筛选

服务的 `tags` 配合顶层 `presets` 使用。示例中的 `/mcp/router?preset=demo` 只列出并调用同时具有 local 和 readonly 标签的服务。原生和混合入口也支持相同参数。客户端可直接访问无筛选入口，标签筛选不能用于授权。

## §4. 工具发现与调用

### 4.1 路由工具

在通用路由或混合模式下，按以下顺序查找并调用工具。

1. 调用 `list_servers`，传入 `{}`，查看服务名、在线状态和工具数量。
2. 调用 `list_tools`，传入 `{"server_name":"clock"}`，获取该服务全部可见工具的定义。
3. 调用 `call_tool`，使用上一步返回的 `server_service` 和对应的参数。

### 4.2 搜索、摘要与分页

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

### 4.3 工具调用示例

向 `call_tool` 传入以下参数，示例服务会返回当前 UTC 时间。

```json
{"server_name":"clock","server_service":"now","params":{}}
```

要将时间转换为上海当地时间，可调用同一服务的 `format` 工具。

```json
{
  "server_name": "clock",
  "server_service": "format",
  "params": {"iso": "2026-01-01T00:00:00Z", "timeZone": "Asia/Shanghai"}
}
```

`server_service` 填原始工具名 `format`。在原生平铺模式下，或在混合模式下勾选该工具后，可直接调用 `clock__format`，只传入上例中 `params` 的内容。

## §5. 使用边界与安全限制

网关仅在回环地址监听，未实现账户、按应用授权或密钥存储。本机其他程序可以调用工具、查看定义、请求重载。不要转发端口。暂不接入私人数据库、不可逆写入工具或生产凭据。客户端共享上游连接，不提供跨用户隔离。stdio 子进程默认只继承 SDK 允许的环境项。

工具名采用服务名加双下划线，完整名称限 64 个字符。现有 1MCP 的命名和项目提示词需要在迁移前对照。当前没有持久化会话或 HTTP 上游自动恢复。

## §6. 工程结构与开发验证

- `src/main.js` 负责启动和关闭网关，`src/cli.js` 提供 Windows 后台管理命令。
- `src/catalog.js` 负责上游连接、工具命名、转发和重载。
- `src/gateway.js` 负责 HTTP 会话及管理页接口。
- `src/router.js` 解析入口路径，处理工具发现、参数校验和路由调用。
- `frontend/` 包含 Vue 管理台。没有前端构建产物时，网关使用 `public/` 下的管理页。
- `test/gateway.test.js` 验证双客户端并发、错误回退、定义变更、HTTP 上游和跨来源请求限制。

在项目根目录运行 `pnpm test` 执行测试套件。修改 Vue 管理台后，运行 `pnpm run build` 并重启网关。已部署的后台实例需要重新部署才能使用更新后的代码。

## §7. 后续计划

授权、会话恢复、资源与提示词支持、配置迁移和发行计划见[路线图](./ROADMAP.md)。

## §8. 致谢（Acknowledgements）

NBDatsuya 负责工具整合与适配。感谢以下项目的作者和贡献者。

- [1MCP](https://github.com/1mcp-app/agent) 还提供了工具搜索、参数计数和清单分页的实现，已用于 `list_tools`。OAuth 授权上下文和错误诊断目前只通过了独立测试，尚未接入网关。
- [MCP Router](https://github.com/mcp-router/mcp-router) 的源码为管理台的功能组织和交互设计提供了参考。[MCP Router 许可条款](https://github.com/mcp-router/mcp-router/blob/main/LICENSE.md)
- [shadcn-vue](https://github.com/unovue/shadcn-vue) 提供了管理台使用的 Button、ScrollArea 和 ScrollBar 组件。[MIT 许可证](https://github.com/unovue/shadcn-vue/blob/dev/LICENSE)

## §9. 许可证

本项目的整合代码适用 [LICENSE](./LICENSE) 中的 MITNC-1.0 条款。上游代码和资源沿用各自的许可，MITNC-1.0 的附加限制不适用于这些材料。

- 1MCP 移植代码、适配改动及[清单中标明的测试代码](./vendor/1mcp/ORIGIN.md)适用 [Apache-2.0](./vendor/1mcp/LICENSE)。
- shadcn-vue 组件中的上游代码适用 [MIT 许可](./LICENSE)。
- Inter 字体由 The Inter Project Authors 提供，适用 [SIL Open Font License 1.1](./frontend/public/fonts/Inter-LICENSE.txt)。
