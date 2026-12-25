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

export function apply(ctx, config) {
  let registered = null;
  let disposeRegistration = null;
  let retryTimer = null;

  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      syncRegistration();
    }, 2000);
    retryTimer.unref?.();
  }

  function syncRegistration() {
    if (typeof ctx.mcpManager?.register !== 'function') {
      scheduleRetry();
      return;
    }
    const live = readLiveConfig(config);
    const entry = buildEntry(live);
    const serialized = JSON.stringify(entry);
    if (disposeRegistration && registered === serialized) return;

    if (disposeRegistration) {
      try { disposeRegistration(); } catch {}
      disposeRegistration = null;
      registered = null;
    }

    try {
      disposeRegistration = ctx.mcpManager.register('valtz', entry);
      registered = serialized;
    } catch {
      registered = null;
      scheduleRetry();
    }
  }

  syncRegistration();
  ctx.effect(() => ctx.on('loader/volatile-update', () => syncRegistration()));
  ctx.effect(() => () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (disposeRegistration) {
      try { disposeRegistration(); } catch {}
      disposeRegistration = null;
      registered = null;
    }
  });
}
