# Splash Memory Manager

Stops the local Splash LLM engine while valtz generation runs, waits for the generation to finish, restarts Splash afterwards only when the current model request uses the Splash provider, starts Splash before Splash-model requests, and stops Splash after it has been idle with no API requests.

The bundle declares two rows: `splash-memory-manager` handles Splash lifecycle and the synchronous generation wait, and `splash-memory-mcp` registers the valtz MCP server itself (`serverName: valtz`) from its transport settings (URL and headers, or a local command, arguments, environment and working directory), so the valtz tools stay available without a separate valtz connector.

DSH's MCP client times out each individual MCP call after 60 seconds by default. Generations can take days, so the plugin's internal wait does not use a fixed total timeout: when an internal `wait_for_generations` call fails with a timeout, the plugin calls it again and keeps waiting; non-timeout failures end the wait as before. This lets long generations finish through repeated MCP checks instead of one long call.

## How it works

### valtz generation

1. The plugin listens to the `tools/execute` waterfall event.
2. When a configured valtz generation tool is about to dispatch, the plugin:
   - Sends SIGTERM to the Splash server process (graceful stop, following Splash's own launcher.py method)
   - Waits up to `stopTimeoutMs` for the process to exit
   - Sends SIGKILL if it hasn't exited
   - Ensures engine child processes are cleaned up
   - The stop and the internal wait happen regardless of the model request's provider; the plugin restarts Splash after the wait only when `exec.agent.session.requestHeader().config.provider` equals `splashProvider`.
3. The plugin dispatches `mcp__valtz__wait_for_generations` internally through DSH's own tool pipeline after the generation tool queues its job, so the generation tool appears synchronous to the agent. This reuses the agent's valtz MCP session and project, so the wait sees the queued job; a separate MCP session would not.
4. The wait runs while Splash is stopped, so valtz has the local machine's memory available for the actual generation.
5. After the wait completes (or fails), when the current model request's provider equals `splashProvider`, the plugin restarts Splash using the same CLI command the Splash app uses, then polls `<splashUrl>/status` until `ready === true`.

### Splash start on message

1. The plugin listens to the `llm/stream` waterfall event.
2. When a model request uses the configured Splash provider (default `splash`):
   - If `autoStartOnMessage` is enabled and `/status` is not `ready`, the plugin starts Splash with the same CLI command.
   - If a process already exists it waits for that process instead of spawning another.
   - The request proceeds after Splash is ready.
3. Requests that use another provider are untouched.

### Idle stop

1. While `stopWhenIdle` is enabled, the plugin polls `/status` every `pollIntervalMs`.
2. It watches `requests.submitted` and active request counts; any new submission or active request resets the idle timer.
3. After `idleTimeoutMs` with no API requests, it stops Splash (SIGTERM, SIGKILL after `stopTimeoutMs`, and engine cleanup).
4. A later Splash-model request starts Splash again when `autoStartOnMessage` is enabled.

### Kill on exit

When `stopOnExit` is enabled, the plugin checks whether the whole Cordis application is unloading (the root fiber is in state 5) while its own effect is disposed. On a normal DeepSeek Harness quit, it immediately sends SIGKILL to the Splash server process and its native engine instead of waiting for the idle timeout. A plugin disable/reload leaves the root fiber active, so it does not kill Splash; the option only triggers when the application shuts down.

### Coordination

The valtz generation cycle holds a shared "Splash held" state for the whole stop → wait → start period:

- An incoming Splash-provider model request waits for the hold to end before checking or starting Splash, so a concurrent message does not restart Splash in the middle of valtz generation.
- The idle monitor skips checks while the hold is active and while a Splash-provider request is in flight.
- All Splash start/stop operations (generation stop/restart, message auto-start, idle stop) are serialized by one operation queue, preventing duplicate spawns and port conflicts.

## Configuration

The bundle exposes two plugin rows, each with its own native `Config` schema and Client settings page (registered into `plugins.row.config`). All fields are volatile: saved changes apply live without restarting the plugin.

### Splash settings

Plugins page (**Configure Splash Memory Manager**), key `dsh-plugin-splash-valtz#splash-memory-manager`:

| Key | Default | Description |
|-----|---------|-------------|
| `heavyTools` | generate_video, generate_image, generate_music, generate_voiceover, generate_sound_effect | Tool names that trigger a Splash stop and a synchronous internal wait; Splash is restarted after the wait only when the current model request uses the Splash provider |
| `autoStartOnMessage` | `true` | Check and start the Splash inference engine before a Splash-provider model request |
| `stopWhenIdle` | `true` | Stop the Splash inference engine after the idle timeout with no API requests |
| `stopOnExit` | `true` | On a normal DeepSeek Harness quit, immediately SIGKILL the Splash inference engine and clean up its engine |
| `idleTimeoutMs` | `600000` | Idle threshold in milliseconds; the settings page offers 5 / 10 / 15 / 30 / 45 / 60 minutes (default 10) |
| `pollIntervalMs` | `15000` | How often `/status` is polled |
| `splashProvider` | `splash` | DSH LLM provider id that uses Splash |
| `splashUrl` | `http://127.0.0.1:8000` | Splash inference engine address; a non-local address is checked only and never started or stopped locally |
| `stopTimeoutMs` | `15000` | Max wait for graceful stop |
| `startTimeoutMs` | `120000` | Max wait for Splash ready |
| `splashRoot` | `/Applications/Splash.app/Contents/Resources/splash` | Splash installation root |
| `splashModel` | `mlx-community/Qwen4-35B-A3B-oQ4e-mtp` | Model identifier |
| `splashModelDir` | `~/Library/Application Support/Splash/models/...` | Model directory |
| `splashLoopAdapter` | `sliderforthewin/Looped-Qwen4-35B-A3B:mlx/default_t2` | LoRA adapter: value passed as `--loop-adapter=...`; an empty value omits the flag |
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

For `streamable-http`, the plugin probes the URL's host and port before registering the valtz MCP server. While the server is unreachable, the registration is disposed and rechecked every 3 seconds, so DSH does not expose its shared MCP resource tools for a stopped server. When the port accepts connections again, the server is registered automatically. `stdio` servers are registered immediately because the configured command starts them.

## Limitations

- Only one heavy tool cycle runs at a time (mutex).
- If Splash fails to restart, the tool result is still returned to the agent.
- The Splash app GUI will show "not running" while the plugin manages the server via CLI.
- The idle monitor applies to any running Splash process, including one started manually, while `stopWhenIdle` is enabled.
- The valtz hold makes requests that arrive during generation wait for the hold to end; a Splash request already in flight when a generation starts is not drained first.
- Process management (local start, idle stop, generation stop/restart, kill on exit) applies only when `splashUrl` points to a local address; a non-local address is checked for readiness but never spawned or killed.
