# dsh-plugin-splash-valtz

DeepSeek Harness (DSH) 插件：在 valtz 本地生成视频、图片、音乐等内容期间自动停止本地 Splash LLM，释放内存；等待生成完成后再自动重启 Splash，让 Agent 继续回答。

插件自带 valtz MCP 连接，不需要另外安装 valtz 连接器。

## 功能

- 拦截 `mcp__valtz__generate_video`、`generate_image`、`generate_music`、`generate_voiceover`、`generate_sound_effect`
- 调用生成工具前停止 Splash，调用 `mcp__valtz__wait_for_generations` 等待生成完成后再重启 Splash
- 内置 valtz MCP 服务器注册（`serverName: valtz`），可在设置中修改连接方式、URL、请求头、启动命令、参数、环境变量、工作目录
- 两个独立的插件设置页：Splash 设置、valtz MCP 设置

## 环境要求

- macOS
- 已安装 Splash.app（默认 `/Applications/Splash.app`）
- valtz.app 正在运行，并开启 MCP 服务
- DeepSeek Harness Desktop 或 `dsh` CLI
- 如果 Splash 的模型路径、缓存目录、端口与你本机不同，在插件设置中修改

## 安装

### GitHub

在 DSH 的插件安装界面输入：

```text
github:hauntek/dsh-plugin-splash-valtz#v1.0.0
```

或：

```text
dsh plugin add github:hauntek/dsh-plugin-splash-valtz#v1.0.0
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

- 触发停止 Splash 的 valtz 工具列表
- Splash 端口
- 停止 Splash 的等待时间
- Splash 启动等待时间
- Splash 安装目录
- 模型标识
- 模型目录
- 缓存目录

### valtz MCP 设置

「Splash 内存管理 · MCP」→「配置 Splash 内存管理 · MCP」

- 连接方式：URL（`streamable-http`）或本地命令（`stdio`）
- URL
- 请求头（键值对；值支持 `${credential:NAME}` 凭据引用或直接写 token）
- 启动命令、参数、环境变量、工作目录（stdio 方式）

默认 MCP 地址为 `http://127.0.0.1:47600/mcp`，默认 Authorization 头使用 DSH 凭据 `${credential:MCP_VALTZ_HEADER_AUTHORIZATION}`。如果该凭据不存在，可以在 MCP 设置页直接填写 `Bearer <token>` 或 token。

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
