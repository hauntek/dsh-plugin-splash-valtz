# Splash Memory Manager

Automatically stops the local Splash LLM engine while valtz generation runs, then restarts Splash after the generation lands.

The bundle declares two rows: `splash-memory-manager` handles Splash and the synchronous generation wait, and `splash-memory-mcp` registers the valtz MCP server itself (`serverName: valtz`) from its transport settings (URL and headers, or a local command, arguments, environment and working directory), so the valtz tools stay available without a separate valtz connector.

## How it works

1. The plugin listens to the `tools/execute` waterfall event.
2. When a configured valtz generation tool is about to dispatch, the plugin:
   - Sends SIGTERM to the Splash server process (graceful stop, following Splash's own launcher.py method)
   - Waits up to `stopTimeoutMs` for the process to exit
   - Sends SIGKILL if it hasn't exited
   - Ensures engine child processes are cleaned up
3. The plugin dispatches `mcp__valtz__wait_for_generations` internally through DSH's own tool pipeline after the generation tool queues its job, so the generation tool appears synchronous to the agent. This reuses the agent's valtz MCP session and project, so the wait sees the queued job; a separate MCP session would not.
4. The wait runs while Splash is stopped, so valtz has the local machine's memory available for the actual generation.
5. After the wait completes (or fails), the plugin restarts Splash using the same CLI command the Splash app uses, then polls `http://127.0.0.1:<port>/status` until `ready === true`.

## Configuration

The bundle exposes two plugin rows, each with its own native `Config` schema and Client settings page (registered into `plugins.row.config`). All fields are volatile: saved changes apply live without restarting the plugin.

### Splash settings

Plugins page (**Configure Splash Memory Manager**), key `dsh-plugin-splash-valtz#splash-memory-manager`:

| Key | Default | Description |
|-----|---------|-------------|
| `heavyTools` | generate_video, generate_image, generate_music, generate_voiceover, generate_sound_effect | Tool names that trigger stop/restart; each generation tool is made synchronous by an internal wait |
| `splashPort` | `8000` | Splash server port |
| `stopTimeoutMs` | `15000` | Max wait for graceful stop |
| `startTimeoutMs` | `120000` | Max wait for Splash ready |
| `splashRoot` | `/Applications/Splash.app/Contents/Resources/splash` | Splash installation root |
| `splashModel` | `mlx-community/Qwen4-35B-A3B-oQ4e-mtp` | Model identifier |
| `splashModelDir` | `~/Library/Application Support/Splash/models/...` | Model directory |
| `splashCacheDir` | `/Volumes/可移动磁盘/Splash/prefix-cache` | Prefix cache directory |

### valtz MCP settings

Plugins page (**Configure Splash Memory Manager · MCP**), key `dsh-plugin-splash-valtz#splash-memory-mcp`. The form follows the official MCP connector layout: a transport choice, URL and request-header rows for `streamable-http`, or command, arguments, environment variables and working directory for `stdio`.

| Key | Default | Description |
|-----|---------|-------------|
| `transport` | `streamable-http` | `streamable-http` or `stdio` |
| `url` | `http://127.0.0.1:47600/mcp` | URL of the `streamable-http` server |
| `headers` | `Authorization: ${credential:MCP_VALTZ_HEADER_AUTHORIZATION}` | Request header key/value pairs; values may be literal or DSH `${credential:NAME}` references |
| `command` | `` | Startup command for `stdio` |
| `args` | `[]` | Arguments for the `stdio` command |
| `env` | `{}` | Environment variables for the `stdio` command |
| `cwd` | `` | Working directory for the `stdio` command |

## Limitations

- Only one heavy tool cycle runs at a time (mutex).
- If Splash fails to restart, the tool result is still returned to the agent.
- The Splash app GUI will show "not running" while the plugin manages the server via CLI.
