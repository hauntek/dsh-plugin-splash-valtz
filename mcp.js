import { connect } from 'node:net';
import { z } from './schema.js';

const DEFAULTS = {
  transport: 'streamable-http',
  url: 'http://127.0.0.1:47600/mcp',
  headers: { Authorization: '${credential:MCP_VALTZ_HEADER_AUTHORIZATION}' },
  command: '',
  args: [],
  env: {},
  cwd: '',
};

const REACHABILITY_POLL_MS = 3000;
const REACHABILITY_TIMEOUT_MS = 1000;

export const Config = z ? z.object({
  transport: z.union(['streamable-http', 'stdio']).default(DEFAULTS.transport).description('连接方式：URL 或本地命令').volatile(),
  url: z.string().default(DEFAULTS.url).description('valtz MCP 地址').volatile(),
  headers: z.dict(z.string()).default(DEFAULTS.headers).description('HTTP 请求头').volatile(),
  command: z.string().default(DEFAULTS.command).description('启动命令（本地命令）').volatile(),
  args: z.array(z.string()).default(DEFAULTS.args).description('启动参数（本地命令）').volatile(),
  env: z.dict(z.string()).default(DEFAULTS.env).description('环境变量（本地命令）').volatile(),
  cwd: z.string().default(DEFAULTS.cwd).description('工作目录（本地命令）').volatile(),
}) : undefined;

export const inject = ['mcpManager'];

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

function buildEntry(live) {
  if (live.transport === 'stdio') {
    return {
      transport: 'stdio',
      command: String(live.command ?? ''),
      args: Array.isArray(live.args) ? live.args.map(String) : [],
      env: live.env && typeof live.env === 'object' && !Array.isArray(live.env) ? { ...live.env } : {},
      ...(live.cwd ? { cwd: String(live.cwd) } : {}),
    };
  }
  return {
    transport: 'streamable-http',
    url: String(live.url ?? ''),
    headers: live.headers && typeof live.headers === 'object' && !Array.isArray(live.headers) ? { ...live.headers } : {},
  };
}

function tcpReachable(rawUrl, timeoutMs = REACHABILITY_TIMEOUT_MS) {
  let endpoint;
  try {
    endpoint = new URL(String(rawUrl ?? ''));
  } catch {
    return Promise.resolve(false);
  }
  if (endpoint.protocol !== 'http:' && endpoint.protocol !== 'https:') return Promise.resolve(false);

  const host = endpoint.hostname.replace(/^\[|\]$/g, '');
  const port = Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80));
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return Promise.resolve(false);

  return new Promise((resolve) => {
    let settled = false;
    let socket;
    const finish = (reachable) => {
      if (settled) return;
      settled = true;
      try { socket?.destroy(); } catch {}
      resolve(reachable);
    };
    try {
      socket = connect({ host, port });
    } catch {
      finish(false);
      return;
    }
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

export function apply(ctx, config) {
  let disposed = false;
  let syncing = false;
  let rerun = false;
  let timer = null;
  let registered = null;
  let disposeRegistration = null;

  function clearRegistration() {
    if (disposeRegistration) {
      try { disposeRegistration(); } catch {}
      disposeRegistration = null;
    }
    registered = null;
  }

  function schedule(delay) {
    if (disposed) return;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    timer = setTimeout(() => {
      timer = null;
      void runSync();
    }, Math.max(0, delay));
    timer.unref?.();
  }

  async function syncOnce() {
    if (disposed) return;

    if (typeof ctx.mcpManager?.register !== 'function') {
      clearRegistration();
      schedule(2000);
      return;
    }

    const live = readLiveConfig(config);
    const entry = buildEntry(live);
    const serialized = JSON.stringify(entry);

    if (live.transport === 'streamable-http') {
      const reachable = await tcpReachable(live.url);
      if (disposed) return;
      if (!reachable) {
        // Do not mount the server while it is unreachable: DSH would otherwise
        // expose the shared MCP resource tools for a server that is not running.
        clearRegistration();
        schedule(REACHABILITY_POLL_MS);
        return;
      }
    }

    if (disposeRegistration && registered === serialized) {
      if (live.transport === 'streamable-http') schedule(REACHABILITY_POLL_MS);
      return;
    }

    clearRegistration();

    try {
      disposeRegistration = ctx.mcpManager.register('valtz', entry);
      registered = serialized;
    } catch {
      registered = null;
      schedule(2000);
      return;
    }

    if (live.transport === 'streamable-http') schedule(REACHABILITY_POLL_MS);
  }

  async function runSync() {
    if (disposed) return;
    if (syncing) {
      rerun = true;
      return;
    }
    syncing = true;
    try {
      await syncOnce();
    } catch {
      if (!disposed) schedule(2000);
    } finally {
      syncing = false;
    }
    if (rerun && !disposed) {
      rerun = false;
      schedule(0);
    }
  }

  function requestSync(delay = 0) {
    if (disposed) return;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (syncing) {
      rerun = true;
      return;
    }
    schedule(delay);
  }

  requestSync(0);

  ctx.effect(() => ctx.on('loader/volatile-update', () => requestSync(0)));
  ctx.effect(() => () => {
    disposed = true;
    rerun = false;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    clearRegistration();
  });
}
