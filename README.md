# dsh-plugin-splash-valtz

DeepSeek Harness (DSH) 插件：发送使用 Splash 模型的消息时，如果 Splash 推理引擎未启动会自动启动；在调用 Valtz 生成工具时自动停止 Splash 推理引擎并等待生成完成；当前模型请求的 provider 是 Splash 时，生成完成后自动重启 Splash 推理引擎。Splash 推理引擎空闲一段时间没有 API 请求后会自动停止；退出 DeepSeek Harness 时可以立即停止 Splash 推理引擎。

插件自带 Valtz MCP 连接，不需要另外安装 Valtz 连接器。

## 功能

- 拦截 `mcp__valtz__generate_video`、`generate_image`、`generate_music`、`generate_voiceover`、`generate_sound_effect`
- 调用生成工具前停止 Splash，并通过 `mcp__valtz__wait_for_generations` 等待生成完成；只有当前模型请求的 provider 是 `splashProvider`（默认 `splash`）时，生成完成后才重启 Splash
- 发送使用 Splash provider 的消息时：检查 `/status`，未就绪则自动启动 Splash 推理引擎（启动命令与 Valtz 生成后的重启命令相同）
- Splash 推理引擎空闲无请求时自动停止：设置页可选 5 / 10 / 15 / 30 / 45 / 60 分钟，默认 10 分钟
- 退出时自动停止 Splash 推理引擎（默认开，可关闭）
- 内置协调机制：Valtz 生成期间其他 Splash 模型请求会等待生成结束，不会在生成中途重新启动 Splash；启停操作串行执行
- 内置 Valtz MCP 服务器注册（`serverName: valtz`），可在设置中修改连接方式、URL、请求头、启动命令、参数、环境变量、工作目录
- 两个独立的插件设置页：Splash 设置、Valtz MCP 设置

## 环境要求

- macOS
- 已安装 Splash.app（默认 `/Applications/Splash.app`）
- Valtz.app 正在运行，并开启 MCP 服务
- DeepSeek Harness Desktop 或 `dsh` CLI
- 如果 Splash 的地址、模型路径、LoRA适配器或缓存目录与你本机不同，在插件设置中修改

## 安装

### GitHub

在 DSH 的插件安装界面输入：

```text
github:hauntek/dsh-plugin-splash-valtz#v1.7.0
```

或：

```text
dsh plugin add github:hauntek/dsh-plugin-splash-valtz#v1.7.0
```

### 下载 Release 包

在 [Releases](https://github.com/hauntek/dsh-plugin-splash-valtz/releases) 页面下载 `dsh-plugin-splash-valtz-<version>.tgz`，然后：

```text
dsh plugin add /绝对路径/dsh-plugin-splash-valtz-<version>.tgz
```

或在 DSH 插件界面输入该 tgz 的本地绝对路径。

### npm

发布到 npm 后可以：

```text
dsh plugin add dsh-plugin-splash-valtz
# 或
pnpm add dsh-plugin-splash-valtz
```

## 设置

打开 DSH 左侧边栏的「插件」页，找到本插件，有两个配置入口：

### Splash 设置

「Splash 内存管理」→「配置 Splash 内存管理」

- 触发停止 Splash 并等待生成完成的 Valtz 工具列表
- 发送消息时自动启动 Splash 推理引擎（默认开）
- 无请求时自动停止 Splash 推理引擎（默认开）
- 退出时自动停止 Splash 推理引擎（默认开）
- 空闲停止时间（5 / 10 / 15 / 30 / 45 / 60 分钟）
- 状态检查间隔（毫秒）
- Splash Provider（默认 `splash`）
- Splash 地址（默认 `http://127.0.0.1:8000`）
- 停止 Splash 的等待时间
- Splash 启动等待时间
- Splash 安装目录
- 模型标识
- 模型目录
- LoRA适配器
- 缓存目录

> Splash 地址默认 `http://127.0.0.1:8000`。填非本地地址时，插件只检查该地址的 `/status` 并等待就绪，不会在本地启动或停止 Splash 进程。

> Valtz 生成期间始终会先停止 Splash 并等待生成完成；只有当前模型请求的 provider 是 `splashProvider` 时，生成完成后才会重启 Splash。provider 不是 Splash 时不会在生成后重启 Splash。

### Valtz MCP 设置

「Splash 内存管理 · MCP」→「配置 Splash 内存管理 · MCP」

- 连接方式：URL（`streamable-http`）或本地命令（`stdio`）
- URL
- 请求头（键值对；值支持 `${credential:NAME}` 凭据引用或直接写 token）
- 启动命令、参数、环境变量、工作目录（stdio 方式）

默认 MCP 地址为 `http://127.0.0.1:47600/mcp`，默认 Authorization 头使用 DSH 凭据 `${credential:MCP_VALTZ_HEADER_AUTHORIZATION}`。如果该凭据不存在，可以在 MCP 设置页直接填写 `Bearer <token>` 或 token。

> 以 URL 方式配置时，插件会先探测 MCP 端口；服务器不可达时不会注册该 MCP 服务器，因此不会加载 `list_mcp_resources`、`list_mcp_resource_templates`、`read_mcp_resource` 这些共享 MCP 资源工具。服务器启动后会自动重新注册。

## 开发与发布

插件不需要构建步骤，源码即发布文件：

```sh
npm pack --pack-destination artifacts
```

发布新版本：

```sh
# 修改 package.json 中的 version，例如 1.0.1
git commit -am "Release 1.0.1"
git tag v1.0.1
git push origin main
git push origin v1.0.1
```

推送 `v*` tag 后，GitHub Actions（`.github/workflows/release.yml`）会校验 tag 与 package.json 版本、打包并创建 GitHub Release，附上 `dsh-plugin-splash-valtz-<version>.tgz`。
