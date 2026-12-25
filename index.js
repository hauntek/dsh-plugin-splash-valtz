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
  splashPort: 8000,
  stopTimeoutMs: 15000,
  startTimeoutMs: 120000,
  splashRoot: '/Applications/Splash.app/Contents/Resources/splash',
  splashModel: 'mlx-community/Qwen4-35B-A3B-oQ4e-mtp',
  splashModelDir: join(SPLASH_SUPPORT, 'models/mlx-community/Qwen4-35B-A3B-oQ4e-mtp'),
  splashCacheDir: '/Volumes/可移动磁盘/Splash/prefix-cache',
};

export const Config = z ? z.object({
  heavyTools: z.array(z.string()).default([...DEFAULTS.heavyTools]).description('触发停止 Splash 并等待生成的 valtz 工具名').volatile(),
  splashPort: z.number().min(1).max(65535).default(DEFAULTS.splashPort).description('Splash HTTP 端口').volatile(),
  stopTimeoutMs: z.number().min(100).default(DEFAULTS.stopTimeoutMs).description('优雅停止 Splash 的最大等待毫秒数').volatile(),
  startTimeoutMs: z.number().min(1000).default(DEFAULTS.startTimeoutMs).description('重启 Splash 并等待就绪的最大毫秒数').volatile(),
  splashRoot: z.string().default(DEFAULTS.splashRoot).description('Splash 安装目录').volatile(),
  splashModel: z.string().default(DEFAULTS.splashModel).description('Splash 模型标识').volatile(),
  splashModelDir: z.string().default(DEFAULTS.splashModelDir).description('Splash 模型目录').volatile(),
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

export function apply(ctx, config) {
  let busy = false;
  const waitToolName = 'mcp__valtz__wait_for_generations';

  function findSplashPid(cfg) {
    const recordPath = join(SPLASH_SUPPORT, `runtime/serve-${cfg.splashPort}.json`);
    try {
      const record = JSON.parse(readFileSync(recordPath, 'utf8'));
      if (record.pid && isProcessAlive(record.pid)) return record.pid;
    } catch {}
    try {
      const out = execFileSync('pgrep', ['-f', `server.server.*--port ${cfg.splashPort}`], {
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

  function isProcessAlive(pid) {
    try { process.kill(pid, 0); return true; } catch { return false; }
  }

  async function waitForGenerations(agent) {
    await ctx.tools.execute({
      calls: [{
        type: 'tool-call',
        id: `splash-memory-manager-wait-${Date.now()}`,
        name: waitToolName,
        arguments: '{}',
      }],
      signal: AbortSignal.timeout(30 * 60 * 1000),
      agent,
    });
  }

  async function stopSplash(cfg) {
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
        await httpGet(`http://127.0.0.1:${cfg.splashPort}/status`, 1000);
        await sleep(500);
      } catch { break; }
    }
  }

  async function startSplash(cfg) {
    try {
      const status = await httpGet(`http://127.0.0.1:${cfg.splashPort}/status`, 2000);
      if (status && status.ready === true) return;
    } catch {}

    const pythonBin = join(cfg.splashRoot, 'python/bin/python3');
    const engineBin = join(cfg.splashRoot, 'engine/splash');
    const recordPath = join(SPLASH_SUPPORT, `runtime/serve-${cfg.splashPort}.json`);

    const env = {
      ...process.env,
      PYTHONPATH: cfg.splashRoot,
      PYTHONUNBUFFERED: '1',
      TRANSFORMERS_VERBOSITY: 'error',
    };

    const child = spawn(pythonBin, [
      '-u', '-P', '-m', 'server.server',
      cfg.splashModelDir,
      '--model', cfg.splashModel,
      '--binary', engineBin,
      '--port', String(cfg.splashPort),
      '--serve-record', recordPath,
      '--no-webui',
      '--idle-release=off',
      '--persistent-cache',
      `--cache-dir=${cfg.splashCacheDir}`,
      '--default-reasoning-effort=none',
    ], { detached: true, stdio: 'ignore', env });
    child.unref();

    const deadline = Date.now() + cfg.startTimeoutMs;
    while (Date.now() < deadline) {
      try {
        const status = await httpGet(`http://127.0.0.1:${cfg.splashPort}/status`, 2000);
        if (status && status.ready === true) return;
      } catch {}
      await sleep(2000);
    }
    throw new Error(`Splash did not become ready within ${cfg.startTimeoutMs}ms`);
  }

  const dispose = ctx.on('tools/execute', async (exec, next) => {
    const toolName = exec.name;

    if (toolName === waitToolName) {
      return next();
    }

    const cfg = readLiveConfig(config);

    if (!Array.isArray(cfg.heavyTools) || !cfg.heavyTools.includes(toolName)) {
      return next();
    }

    while (busy) await sleep(200);
    busy = true;

    try {
      await stopSplash(cfg);
      const result = await next();
      await waitForGenerations(exec.agent);

      return result;
    } finally {
      try {
        await startSplash(cfg);
      } catch {}
      busy = false;
    }
  });

  ctx.effect(() => dispose);
}
