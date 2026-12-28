import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { z } from './schema.js';

const HOME = homedir();
const SPLASH_SUPPORT = join(HOME, 'Library/Application Support/Splash');

const DEFAULTS = {
  // Generation tools return quickly, so the plugin dispatches wait_for_generations internally.
  heavyTools: [
    'mcp__valtz__generate_video',
    'mcp__valtz__generate_image',
    'mcp__valtz__generate_music',
    'mcp__valtz__generate_voiceover',
    'mcp__valtz__generate_sound_effect',
  ],
  autoStartOnMessage: true,
  stopWhenIdle: true,
  stopOnExit: true,
  idleTimeoutMs: 600000,
  pollIntervalMs: 15000,
  splashProvider: 'splash',
  splashUrl: 'http://127.0.0.1:8000',
  stopTimeoutMs: 15000,
  startTimeoutMs: 120000,
  splashRoot: '/Applications/Splash.app/Contents/Resources/splash',
  splashModel: 'mlx-community/Qwen4-35B-A3B-oQ4e-mtp',
  splashModelDir: join(SPLASH_SUPPORT, 'models/mlx-community/Qwen4-35B-A3B-oQ4e-mtp'),
  splashLoopAdapter: 'sliderforthewin/Looped-Qwen4-35B-A3B:mlx/default_t2',
  splashCacheDir: '/Volumes/可移动磁盘/Splash/prefix-cache',
};

export const Config = z ? z.object({
  heavyTools: z.array(z.string()).default([...DEFAULTS.heavyTools]).description('触发停止 Splash 并等待生成的 valtz 工具名；生成完成后仅当前模型请求的 provider 是 Splash 时才重启 Splash').volatile(),
  autoStartOnMessage: z.boolean().default(DEFAULTS.autoStartOnMessage).description('使用 Splash provider 发送消息时自动检查并启动 Splash 推理引擎').volatile(),
  stopWhenIdle: z.boolean().default(DEFAULTS.stopWhenIdle).description('没有 API 请求时自动停止 Splash 推理引擎').volatile(),
  stopOnExit: z.boolean().default(DEFAULTS.stopOnExit).description('退出 DeepSeek Harness 时立即停止 Splash 推理引擎').volatile(),
  idleTimeoutMs: z.number().min(1000).default(DEFAULTS.idleTimeoutMs).description('连续多久没有 API 请求后停止 Splash（毫秒）；设置页可选 5 / 10 / 15 / 30 / 45 / 60 分钟').volatile(),
  pollIntervalMs: z.number().min(1000).default(DEFAULTS.pollIntervalMs).description('轮询 Splash /status 的间隔（毫秒）').volatile(),
  splashProvider: z.string().default(DEFAULTS.splashProvider).description('DSH 中 Splash 对应的 LLM provider id').volatile(),
  splashUrl: z.string().default(DEFAULTS.splashUrl).description('Splash 推理引擎地址，默认 http://127.0.0.1:8000').volatile(),
  stopTimeoutMs: z.number().min(100).default(DEFAULTS.stopTimeoutMs).description('优雅停止 Splash 的最大等待毫秒数').volatile(),
  startTimeoutMs: z.number().min(1000).default(DEFAULTS.startTimeoutMs).description('重启 Splash 并等待就绪的最大毫秒数').volatile(),
  splashRoot: z.string().default(DEFAULTS.splashRoot).description('Splash 安装目录').volatile(),
  splashModel: z.string().default(DEFAULTS.splashModel).description('Splash 模型标识').volatile(),
  splashModelDir: z.string().default(DEFAULTS.splashModelDir).description('Splash 模型目录').volatile(),
  splashLoopAdapter: z.string().default(DEFAULTS.splashLoopAdapter).description('Splash LoRA适配器').volatile(),
  splashCacheDir: z.string().default(DEFAULTS.splashCacheDir).description('Splash 前缀缓存目录').volatile(),
}) : undefined;

export const inject = ['tools'];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function httpGet(url, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve(null); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

function readLiveConfig(config) {
  const cfg = { ...DEFAULTS };
  if (!config || typeof config !== 'object') return cfg;
  for (const key of Object.keys(DEFAULTS)) {
    const value = config[key];
    if (value === undefined) continue;
    cfg[key] = value && typeof value === 'object' && typeof value.get === 'function'
      ? value.get()
      : value;
  }
  return cfg;
}

function activeRequestCount(status) {
  let count = 0;
  if (Array.isArray(status.active_requests)) count += status.active_requests.length;
  else if (typeof status.active_requests === 'number') count += status.active_requests;
  if (typeof status.http?.requests?.active === 'number') count += status.http.requests.active;
  if (typeof status.admission?.waiting === 'number') count += status.admission.waiting;
  return count;
}

const DEFAULT_SPLASH_URL = 'http://127.0.0.1:8000';

function splashEndpointFrom(rawValue) {
  const raw = String(rawValue ?? '').trim();
  const input = raw === '' ? DEFAULT_SPLASH_URL : raw;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `http://${input}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('unsupported protocol');
    return {
      url,
      host: url.hostname.replace(/^\[|\]$/g, '').toLowerCase(),
      port: url.port || (url.protocol === 'https:' ? '443' : '80'),
    };
  } catch {
    const url = new URL(DEFAULT_SPLASH_URL);
    return { url, host: '127.0.0.1', port: '8000' };
  }
}

function splashEndpoint(cfg) {
  return splashEndpointFrom(cfg?.splashUrl);
}

function splashStatusUrl(cfg) {
  const { url } = splashEndpoint(cfg);
  return `${url.protocol}//${url.host}/status`;
}

function isLocalSplashHost(endpoint) {
  const host = endpoint.host;
  return host === '127.0.0.1'
    || host === 'localhost'
    || host === '::1'
    || host === '0.0.0.0'
    || host === '::';
}

function findRootFiber(ctx) {
  let fiber = ctx?.fiber;
  if (!fiber) return undefined;
  let guard = 0;
  while (fiber.parent && fiber.parent.fiber && fiber.parent.fiber !== fiber && guard < 100) {
    fiber = fiber.parent.fiber;
    guard += 1;
  }
  return fiber;
}

export function apply(ctx, config) {
  let busy = false;
  let holdCount = 0;
  const holdWaiters = new Set();
  let activeSplashRequests = 0;
  let splashOp = Promise.resolve();
  let disposed = false;
  let monitorTimer = null;
  let lastActivityAt = null;
  let lastInstanceKey = null;
  let lastSubmitted = null;
  const waitToolName = 'mcp__valtz__wait_for_generations';
  // Cordis root fiber: state 5 while the whole application is unloading.
  const rootFiber = findRootFiber(ctx);

  function withSplashOp(fn) {
    const run = splashOp.then(fn, fn);
    splashOp = run.then(() => undefined, () => undefined);
    return run;
  }

  function acquireHold() {
    holdCount += 1;
  }

  function releaseHold() {
    holdCount = Math.max(0, holdCount - 1);
    if (holdCount === 0) {
      for (const resolve of holdWaiters) resolve();
      holdWaiters.clear();
    }
  }

  function waitForHoldRelease() {
    if (holdCount === 0) return Promise.resolve();
    return new Promise((resolve) => holdWaiters.add(resolve));
  }

  function findSplashPid(cfg) {
    const port = splashEndpoint(cfg).port;
    const recordPath = join(SPLASH_SUPPORT, `runtime/serve-${port}.json`);
    try {
      const record = JSON.parse(readFileSync(recordPath, 'utf8'));
      if (record.pid && isProcessAlive(record.pid)) return record.pid;
    } catch {}
    try {
      const out = execFileSync('pgrep', ['-f', `server.server.*--port ${port}`], {
        encoding: 'utf8',
        timeout: 3000,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (out) {
        const pid = parseInt(out.split('\n')[0], 10);
        if (pid && isProcessAlive(pid)) return pid;
      }
    } catch {}
    return null;
  }

  function killSplashNow(cfg) {
    const endpoint = splashEndpoint(cfg);
    if (!isLocalSplashHost(endpoint)) return;
    const pids = new Set();
    const recordPath = join(SPLASH_SUPPORT, `runtime/serve-${endpoint.port}.json`);
    try {
      const record = JSON.parse(readFileSync(recordPath, 'utf8'));
      if (record.pid) pids.add(record.pid);
    } catch {}
    try {
      const out = execFileSync('pgrep', ['-f', `server.server.*--port ${endpoint.port}`], {
        encoding: 'utf8',
        timeout: 2000,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      for (const line of out.split('\n')) {
        const pid = parseInt(line, 10);
        if (pid) pids.add(pid);
      }
    } catch {}
    for (const pid of pids) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }
    try {
      execFileSync('pkill', ['-9', '-f', 'splash/engine/splash serve-native'], {
        timeout: 3000,
        stdio: ['ignore', 'ignore', 'ignore'],
      });
    } catch {}
  }

  function isProcessAlive(pid) {
    try { process.kill(pid, 0); return true; } catch { return false; }
  }

  async function waitForGenerations(agent) {
    for (;;) {
      const result = await ctx.tools.execute({
        calls: [{
          type: 'tool-call',
          id: `splash-memory-manager-wait-${Date.now()}`,
          name: waitToolName,
          arguments: '{}',
        }],
        signal: new AbortController().signal,
        agent,
      });
      const toolResult = result?.results?.[0]?.result;
      if (!toolResult?.isError) return result;
      const details = String(JSON.stringify({ error: toolResult.error, content: toolResult.content }) ?? '').toLowerCase();
      const timedOut = details.includes('timeout') || details.includes('timed out') || details.includes('request_timeout') || details.includes('mcp_timeout');
      if (!timedOut) return result;
      await sleep(1000);
    }
  }

  async function stopSplash(cfg) {
    if (!isLocalSplashHost(splashEndpoint(cfg))) return;
    const pid = findSplashPid(cfg);
    if (!pid || !isProcessAlive(pid)) return;

    try { process.kill(pid, 'SIGTERM'); } catch { return; }

    const deadline = Date.now() + cfg.stopTimeoutMs;
    while (Date.now() < deadline) {
      if (!isProcessAlive(pid)) break;
      await sleep(500);
    }

    if (isProcessAlive(pid)) {
      try { process.kill(pid, 'SIGKILL'); } catch {}
    }

    try {
      execFileSync('pkill', ['-9', '-f', 'splash/engine/splash serve-native'], {
        timeout: 5000,
        stdio: ['ignore', 'ignore', 'ignore'],
      });
    } catch {}

    // Wait for port to be free
    const portDeadline = Date.now() + 5000;
    while (Date.now() < portDeadline) {
      try {
        await httpGet(splashStatusUrl(cfg), 1000);
        await sleep(500);
      } catch { break; }
    }
  }

  async function isReady(cfg) {
    try {
      const status = await httpGet(splashStatusUrl(cfg), 2000);
      return Boolean(status && status.ready === true);
    } catch {
      return false;
    }
  }

  async function waitForReady(cfg) {
    const deadline = Date.now() + cfg.startTimeoutMs;
    while (Date.now() < deadline) {
      if (await isReady(cfg)) return true;
      await sleep(2000);
    }
    return false;
  }

  function spawnSplash(cfg) {
    const port = splashEndpoint(cfg).port;
    const pythonBin = join(cfg.splashRoot, 'python/bin/python3');
    const engineBin = join(cfg.splashRoot, 'engine/splash');
    const recordPath = join(SPLASH_SUPPORT, `runtime/serve-${port}.json`);

    const env = {
      ...process.env,
      PYTHONPATH: cfg.splashRoot,
      PYTHONUNBUFFERED: '1',
      TRANSFORMERS_VERBOSITY: 'error',
      // Match the packaged Splash app's server environment.
      PYTHONNOUSERSITE: '1',
      PYTHONDONTWRITEBYTECODE: '1',
      HF_HUB_OFFLINE: '1',
    };

    const args = [
      '-u', '-P', '-m', 'server.server',
      cfg.splashModelDir,
      '--model', cfg.splashModel,
      '--binary', engineBin,
      '--port', String(port),
      '--serve-record', recordPath,
      '--no-webui',
      '--idle-release=off',
      '--persistent-cache',
      `--cache-dir=${cfg.splashCacheDir}`,
      '--default-reasoning-effort=none',
    ];
    const loopAdapter = String(cfg.splashLoopAdapter ?? '').trim();
    if (loopAdapter) args.push(`--loop-adapter=${loopAdapter}`);
    const child = spawn(pythonBin, args, { detached: true, stdio: 'ignore', env });
    child.unref();
  }

  async function startSplash(cfg) {
    if (await isReady(cfg)) return;
    if (isLocalSplashHost(splashEndpoint(cfg)) && !findSplashPid(cfg)) {
      spawnSplash(cfg);
    }
    if (!(await waitForReady(cfg))) {
      throw new Error(`Splash did not become ready within ${cfg.startTimeoutMs}ms`);
    }
  }

  async function ensureSplash() {
    while (true) {
      if (await isReady(readLiveConfig(config))) return;
      if (holdCount > 0) {
        await waitForHoldRelease();
        continue;
      }
      const handled = await withSplashOp(async () => {
        const cfg = readLiveConfig(config);
        if (await isReady(cfg)) return true;
        if (holdCount > 0) return false;
        await startSplash(cfg);
        return true;
      });
      if (handled) return;
    }
  }

  function resetIdle() {
    lastActivityAt = null;
    lastInstanceKey = null;
    lastSubmitted = null;
  }

  async function monitorTick() {
    const cfg = readLiveConfig(config);
    if (!cfg.stopWhenIdle || !isLocalSplashHost(splashEndpoint(cfg))) {
      resetIdle();
      return;
    }
    if (holdCount > 0) {
      resetIdle();
      return;
    }
    if (activeSplashRequests > 0) {
      lastActivityAt = Date.now();
      return;
    }

    let status = null;
    try {
      status = await httpGet(splashStatusUrl(cfg), 1500);
    } catch {}

    if (!status || status.ready !== true) {
      resetIdle();
      return;
    }

    const now = Date.now();
    const instanceKey = `${status.instance?.id ?? ''}|${status.instance?.started_at ?? ''}`;
    const submitted = Number(status.requests?.submitted ?? 0);
    const active = activeRequestCount(status);

    if (instanceKey !== lastInstanceKey) {
      lastInstanceKey = instanceKey;
      lastSubmitted = submitted;
      lastActivityAt = now;
      return;
    }

    if (submitted !== lastSubmitted || active > 0) {
      lastSubmitted = submitted;
      lastActivityAt = now;
    }
    if (active > 0) lastActivityAt = now;

    if (lastActivityAt === null || now - lastActivityAt < cfg.idleTimeoutMs) return;

    await withSplashOp(async () => {
      const live = readLiveConfig(config);
      if (!live.stopWhenIdle || !isLocalSplashHost(splashEndpoint(live)) || holdCount > 0 || activeSplashRequests > 0) return;

      let fresh = null;
      try {
        fresh = await httpGet(splashStatusUrl(live), 1500);
      } catch {}
      if (!fresh || fresh.ready !== true) return;

      const freshKey = `${fresh.instance?.id ?? ''}|${fresh.instance?.started_at ?? ''}`;
      if (freshKey !== lastInstanceKey) return;
      if (activeRequestCount(fresh) > 0) return;
      if (Number(fresh.requests?.submitted ?? 0) !== lastSubmitted) return;

      try {
        await stopSplash(live);
      } catch {}
      resetIdle();
    });
  }

  function scheduleMonitor(delay) {
    if (disposed) return;
    monitorTimer = setTimeout(async () => {
      monitorTimer = null;
      try {
        await monitorTick();
      } catch {}
      if (!disposed) {
        const cfg = readLiveConfig(config);
        const interval = Math.max(1000, Number(cfg.pollIntervalMs) || 15000);
        scheduleMonitor(interval);
      }
    }, Math.max(1000, delay));
    monitorTimer.unref?.();
  }

  const disposeHeavy = ctx.on('tools/execute', async (exec, next) => {
    const toolName = exec.name;

    if (toolName === waitToolName) {
      return next();
    }

    const cfg = readLiveConfig(config);

    if (!Array.isArray(cfg.heavyTools) || !cfg.heavyTools.includes(toolName)) {
      return next();
    }

    const requestProvider = exec.agent?.session?.requestHeader?.()?.config?.provider;
    const isSplashRequest = requestProvider === cfg.splashProvider;

    while (busy) await sleep(200);
    busy = true;
    acquireHold();

    try {
      await withSplashOp(async () => {
        await stopSplash(readLiveConfig(config));
      });
      const result = await next();
      await waitForGenerations(exec.agent);

      return result;
    } finally {
      if (isSplashRequest) {
        try {
          await withSplashOp(async () => {
            await startSplash(readLiveConfig(config));
          });
        } catch {}
      }
      releaseHold();
      busy = false;
    }
  });

  const disposeStream = ctx.on('llm/stream', (options, next) => {
    const cfg = readLiveConfig(config);
    if (options?.provider !== cfg.splashProvider) return next();

    return (async function* () {
      activeSplashRequests += 1;
      try {
        while (holdCount > 0) {
          await waitForHoldRelease();
        }
        if (readLiveConfig(config).autoStartOnMessage) {
          await ensureSplash();
        }
        yield* next();
      } finally {
        activeSplashRequests -= 1;
      }
    })();
  });

  ctx.effect(() => disposeHeavy);
  ctx.effect(() => disposeStream);
  ctx.effect(() => () => {
    disposed = true;
    if (monitorTimer) {
      clearTimeout(monitorTimer);
      monitorTimer = null;
    }
    const cfg = readLiveConfig(config);
    if (cfg.stopOnExit && rootFiber && rootFiber.state === 5) {
      try { killSplashNow(cfg); } catch {}
    }
  });

  scheduleMonitor(1000);
}
