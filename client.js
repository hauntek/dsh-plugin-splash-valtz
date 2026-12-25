window.__ModuleLoader__.load({
  id: 'dsh-plugin-splash-valtz',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'splashMemoryManager';

    const SPLASH_FIELDS = [
      { key: 'heavyTools', kind: 'list' },
      { key: 'splashPort', kind: 'number', min: 1, max: 65535 },
      { key: 'stopTimeoutMs', kind: 'number', min: 100 },
      { key: 'startTimeoutMs', kind: 'number', min: 1000 },
      { key: 'splashRoot', kind: 'text' },
      { key: 'splashModel', kind: 'text' },
      { key: 'splashModelDir', kind: 'text' },
      { key: 'splashCacheDir', kind: 'text' },
    ];

    const zh = {
      summarySplash: '生成期间停止 Splash，完成后自动重启',
      summaryMcp: 'valtz MCP 连接：连接方式、地址、请求头或启动命令',
      heavyTools: '触发工具',
      heavyToolsHint: '每行一个工具名；这些工具调用会先停止 Splash 并等待生成完成，再重启 Splash',
      splashPort: 'Splash 端口',
      splashPortHint: 'Splash HTTP 服务端口，默认 8000',
      stopTimeoutMs: '停止等待 (ms)',
      stopTimeoutMsHint: '发送 SIGTERM 后等待 Splash 退出的最长时间',
      startTimeoutMs: '启动等待 (ms)',
      startTimeoutMsHint: '重启 Splash 后等待就绪的最长时间',
      splashRoot: 'Splash 安装目录',
      splashRootHint: 'Splash.app 内 Resources/splash 的路径',
      splashModel: '模型标识',
      splashModelHint: '传给 Splash 的 --model 值',
      splashModelDir: '模型目录',
      splashModelDirHint: '本地模型文件的绝对路径',
      splashCacheDir: '缓存目录',
      splashCacheDirHint: '--cache-dir 前缀缓存目录',
      transport: '连接方式',
      transportUrl: 'URL（远程）',
      transportStdio: '本地命令（stdio）',
      url: 'URL',
      urlHint: 'valtz MCP 服务器地址，例如 http://127.0.0.1:47600/mcp',
      headers: '请求头',
      headersHint: '键值对；值可以写 ${credential:NAME} 凭据引用，也可以直接写 token',
      command: '启动命令',
      commandHint: 'stdio 方式下运行的命令',
      args: '参数',
      argsHint: '启动命令的参数',
      env: '环境变量',
      envHint: '键值对',
      cwd: '工作目录',
      cwdHint: '可选',
      addHeader: '添加请求头',
      addEnv: '添加环境变量',
      addArg: '添加参数',
      rowKey: '名称',
      rowValue: '值',
      removeRow: '删除这一行',
      argLabel: '参数',
      missingCommand: '请填写启动命令',
      missingUrl: '请填写有效的 URL',
      save: '保存',
      saving: '保存中…',
      reset: '恢复默认',
      saved: '已保存',
      saveFailed: '保存失败，请重试',
      noChanges: '没有改动',
      invalidField: '无效值',
      readOnly: '当前配置为只读',
      loading: '正在加载配置…',
      unavailable: '当前无法配置此插件',
    };

    const en = {
      summarySplash: 'Stops Splash during generation and restarts it afterwards',
      summaryMcp: 'valtz MCP connection: transport, URL, headers or startup command',
      heavyTools: 'Trigger tools',
      heavyToolsHint: 'One tool name per line; calls to these stop Splash, wait for generation, then restart Splash',
      splashPort: 'Splash port',
      splashPortHint: 'Splash HTTP port, default 8000',
      stopTimeoutMs: 'Stop timeout (ms)',
      stopTimeoutMsHint: 'Longest wait for Splash to exit after SIGTERM',
      startTimeoutMs: 'Start timeout (ms)',
      startTimeoutMsHint: 'Longest wait for Splash to become ready after restart',
      splashRoot: 'Splash install dir',
      splashRootHint: 'Path to Resources/splash inside Splash.app',
      splashModel: 'Model id',
      splashModelHint: 'Value passed to Splash --model',
      splashModelDir: 'Model directory',
      splashModelDirHint: 'Absolute path of the local model files',
      splashCacheDir: 'Cache directory',
      splashCacheDirHint: '--cache-dir prefix cache directory',
      transport: 'Transport',
      transportUrl: 'URL (remote)',
      transportStdio: 'Local command (stdio)',
      url: 'URL',
      urlHint: 'valtz MCP server URL, e.g. http://127.0.0.1:47600/mcp',
      headers: 'Headers',
      headersHint: 'Key/value pairs; a value can be a ${credential:NAME} reference or a literal token',
      command: 'Command',
      commandHint: 'Command run for stdio transport',
      args: 'Arguments',
      argsHint: 'Arguments for the command',
      env: 'Environment',
      envHint: 'Key/value pairs',
      cwd: 'Working directory',
      cwdHint: 'Optional',
      addHeader: 'Add header',
      addEnv: 'Add environment variable',
      addArg: 'Add argument',
      rowKey: 'Name',
      rowValue: 'Value',
      removeRow: 'Remove this row',
      argLabel: 'Argument',
      missingCommand: 'Enter a command',
      missingUrl: 'Enter a valid URL',
      save: 'Save',
      saving: 'Saving…',
      reset: 'Reset to default',
      saved: 'Saved',
      saveFailed: 'Save failed, try again',
      noChanges: 'No changes',
      invalidField: 'Invalid value',
      readOnly: 'Configuration is read-only',
      loading: 'Loading configuration…',
      unavailable: 'This plugin cannot be configured right now',
    };

    const inputStyle = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '6px 8px',
      borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-layer-1)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 13,
      fontFamily: 'inherit',
    };
    const labelStyle = { display: 'block', fontWeight: 500, marginBottom: 2 };
    const hintStyle = { color: 'var(--dsw-alias-label-secondary)', fontSize: 12 };
    const buttonStyle = {
      padding: '6px 14px',
      borderRadius: 6,
      border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-layer-2)',
      color: 'var(--dsw-alias-label-primary)',
      cursor: 'pointer',
      fontSize: 13,
    };
    const rowStyle = { display: 'flex', gap: 6, marginBottom: 6, alignItems: 'center' };
    const rowInputStyle = { ...inputStyle, flex: 1, minWidth: 0 };

    function toText(field, value) {
      if (field.kind === 'list') return Array.isArray(value) ? value.join('\n') : (value == null ? '' : String(value));
      return value == null ? '' : String(value);
    }

    function fromText(field, text) {
      if (field.kind === 'list') {
        return String(text).split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
      }
      if (field.kind === 'number') {
        const raw = String(text).trim();
        if (raw === '') return undefined;
        const n = Number(raw);
        if (!Number.isFinite(n)) return undefined;
        if (field.min !== undefined && n < field.min) return undefined;
        if (field.max !== undefined && n > field.max) return undefined;
        return n;
      }
      return String(text);
    }

    function SettingsForm(props) {
      const view = props.view;
      const form = props.form;
      const fields = props.fields;
      const t = typeof props.t === 'function' ? props.t : (key) => zh[key] || key;

      const state = form && form.state;
      const [draft, setDraft] = React.useState({});
      const [saving, setSaving] = React.useState(false);
      const [message, setMessage] = React.useState('');

      const revision = state && state.revision;
      const status = state && state.status;
      const value = state && state.status === 'ready' ? state.value : undefined;

      React.useEffect(() => {
        if (!value) return;
        const next = {};
        for (const field of fields) next[field.key] = toText(field, value[field.key]);
        setDraft(next);
        setMessage('');
      }, [revision, status]);

      if (view === 'summary') return h('span', null, t(props.summaryKey));
      if (!form || !state) return h('div', { style: hintStyle }, t('unavailable'));
      if (state.status === 'loading') return h('div', { style: hintStyle }, t('loading'));
      if (state.status !== 'ready' || !value) return h('div', { style: hintStyle }, t('unavailable'));

      const writable = state.writable === true;
      const setField = (key, text) => setDraft((d) => ({ ...d, [key]: text }));

      const collect = () => {
        const ops = [];
        for (const field of fields) {
          const text = draft[field.key] ?? toText(field, value[field.key]);
          const parsed = fromText(field, text);
          if (parsed === undefined) return { error: field };
          if (JSON.stringify(parsed) !== JSON.stringify(value[field.key])) {
            ops.push({ op: 'set', path: [field.key], value: parsed });
          }
        }
        return { ops };
      };

      const applyMutation = (ops) => {
        setSaving(true);
        setMessage('');
        Promise.resolve(form.mutate(ops, state.revision))
          .then((ok) => {
            setSaving(false);
            setMessage(ok === false ? t('saveFailed') : t('saved'));
          })
          .catch(() => {
            setSaving(false);
            setMessage(t('saveFailed'));
          });
      };

      const save = (event) => {
        if (event) event.preventDefault();
        if (!writable || saving) return;
        const { ops, error } = collect();
        if (error) {
          setMessage(`${t('invalidField')}: ${t(error.key)}`);
          return;
        }
        if (ops.length === 0) {
          setMessage(t('noChanges'));
          return;
        }
        applyMutation(ops);
      };

      const resetAll = () => {
        if (!writable || saving) return;
        applyMutation(fields.map((field) => ({ op: 'unset', path: [field.key] })));
      };

      const rows = fields.map((field) => {
        const text = draft[field.key] ?? toText(field, value[field.key]);
        const id = `splash-config-${field.key}`;
        const control = field.kind === 'list'
          ? h('textarea', {
              id,
              value: text,
              rows: 5,
              disabled: !writable || saving,
              onChange: (e) => setField(field.key, e.target.value),
              style: { ...inputStyle, resize: 'vertical', minHeight: 96 },
            })
          : h('input', {
              id,
              type: field.kind === 'number' ? 'number' : 'text',
              value: text,
              min: field.min,
              max: field.max,
              disabled: !writable || saving,
              onChange: (e) => setField(field.key, e.target.value),
              style: inputStyle,
            });
        return h('div', { key: field.key, style: { marginBottom: 12 } },
          h('label', { htmlFor: id, style: labelStyle }, t(field.key)),
          h('div', { style: hintStyle }, t(`${field.key}Hint`)),
          h('div', { style: { marginTop: 4 } }, control)
        );
      });

      const messageColor = message === t('saved')
        ? 'var(--dsw-alias-state-success-primary)'
        : 'var(--dsw-alias-state-error-primary)';

      return h('form', {
        onSubmit: save,
        style: { display: 'block', padding: '4px 0 12px', color: 'var(--dsw-alias-label-primary)', fontSize: 13, lineHeight: 1.5 },
      },
        rows,
        message ? h('div', { style: { marginBottom: 8, color: messageColor } }, message) : null,
        !writable ? h('div', { style: { marginBottom: 8, ...hintStyle } }, t('readOnly')) : null,
        h('div', { style: { display: 'flex', gap: 8, marginTop: 12 } },
          h('button', {
            type: 'submit',
            disabled: !writable || saving,
            style: { ...buttonStyle, background: 'var(--dsw-alias-brand-primary)', color: 'var(--dsw-alias-bg-base)', borderColor: 'transparent' },
          }, saving ? t('saving') : t('save')),
          h('button', {
            type: 'button',
            disabled: !writable || saving,
            onClick: resetAll,
            style: buttonStyle,
          }, t('reset'))
        )
      );
    }

    function SplashSettingsPage(props) {
      return h(SettingsForm, { ...props, fields: SPLASH_FIELDS, summaryKey: 'summarySplash' });
    }

    function objectRows(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      return Object.entries(value).map(([key, raw]) => ({ key, value: String(raw ?? '') }));
    }

    function rowsObject(rows) {
      const out = {};
      for (const row of rows || []) {
        const key = String(row.key ?? '').trim();
        if (key === '') continue;
        out[key] = String(row.value ?? '');
      }
      return out;
    }

    function mcpDraft(value) {
      const v = value || {};
      return {
        transport: v.transport === 'stdio' ? 'stdio' : 'streamable-http',
        url: String(v.url ?? ''),
        headers: objectRows(v.headers),
        command: String(v.command ?? ''),
        args: Array.isArray(v.args) ? v.args.map((arg) => String(arg ?? '')) : [],
        env: objectRows(v.env),
        cwd: String(v.cwd ?? ''),
      };
    }

    function McpSettingsPage(props) {
      const view = props.view;
      const form = props.form;
      const t = typeof props.t === 'function' ? props.t : (key) => zh[key] || key;

      const state = form && form.state;
      const [draft, setDraft] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [message, setMessage] = React.useState('');

      const revision = state && state.revision;
      const status = state && state.status;
      const value = state && state.status === 'ready' ? state.value : undefined;

      React.useEffect(() => {
        if (!value) return;
        setDraft(mcpDraft(value));
        setMessage('');
      }, [revision, status]);

      if (view === 'summary') return h('span', null, t('summaryMcp'));
      if (!form || !state) return h('div', { style: hintStyle }, t('unavailable'));
      if (state.status === 'loading') return h('div', { style: hintStyle }, t('loading'));
      if (state.status !== 'ready' || !value) return h('div', { style: hintStyle }, t('unavailable'));
      if (!draft) return h('div', { style: hintStyle }, t('loading'));

      const writable = state.writable === true;
      const disabled = !writable || saving;

      const setDraftField = (key, val) => setDraft((d) => ({ ...d, [key]: val }));
      const setRow = (field, index, part) => setDraft((d) => ({
        ...d,
        [field]: d[field].map((row, i) => (i === index ? { ...row, ...part } : row)),
      }));
      const addRow = (field) => setDraft((d) => ({ ...d, [field]: [...d[field], { key: '', value: '' }] }));
      const removeRow = (field, index) => setDraft((d) => ({ ...d, [field]: d[field].filter((_, i) => i !== index) }));
      const setArg = (index, text) => setDraft((d) => ({ ...d, args: d.args.map((arg, i) => (i === index ? text : arg)) }));
      const addArg = () => setDraft((d) => ({ ...d, args: [...d.args, ''] }));
      const removeArg = (index) => setDraft((d) => ({ ...d, args: d.args.filter((_, i) => i !== index) }));

      const build = () => {
        if (draft.transport === 'stdio') {
          return {
            transport: 'stdio',
            command: draft.command,
            args: draft.args.map((arg) => arg.trim()).filter((arg) => arg !== ''),
            env: rowsObject(draft.env),
            cwd: draft.cwd,
          };
        }
        return {
          transport: 'streamable-http',
          url: draft.url.trim(),
          headers: rowsObject(draft.headers),
        };
      };

      const applyMutation = (ops) => {
        setSaving(true);
        setMessage('');
        Promise.resolve(form.mutate(ops, state.revision))
          .then((ok) => {
            setSaving(false);
            setMessage(ok === false ? t('saveFailed') : t('saved'));
          })
          .catch(() => {
            setSaving(false);
            setMessage(t('saveFailed'));
          });
      };

      const save = (event) => {
        if (event) event.preventDefault();
        if (disabled) return;
        const next = build();
        if (next.transport === 'stdio' && next.command.trim() === '') {
          setMessage(t('missingCommand'));
          return;
        }
        if (next.transport === 'streamable-http') {
          let valid = false;
          try {
            const parsed = new URL(next.url);
            valid = parsed.protocol === 'http:' || parsed.protocol === 'https:';
          } catch {}
          if (!valid) {
            setMessage(t('missingUrl'));
            return;
          }
        }
        const ops = [];
        for (const key of Object.keys(next)) {
          if (JSON.stringify(next[key]) !== JSON.stringify(value[key])) {
            ops.push({ op: 'set', path: [key], value: next[key] });
          }
        }
        if (ops.length === 0) {
          setMessage(t('noChanges'));
          return;
        }
        applyMutation(ops);
      };

      const resetAll = () => {
        if (disabled) return;
        applyMutation(['transport', 'url', 'headers', 'command', 'args', 'env', 'cwd']
          .map((key) => ({ op: 'unset', path: [key] })));
      };

      const fieldBlock = (key, control) => h('div', { key, style: { marginBottom: 12 } },
        h('label', { style: labelStyle }, t(key)),
        h('div', { style: hintStyle }, t(`${key}Hint`)),
        h('div', { style: { marginTop: 4 } }, control),
      );

      const keyValueRows = (field, addLabel) => h('div', { style: { marginBottom: 12 } },
        h('div', { style: labelStyle }, t(field)),
        h('div', { style: hintStyle }, t(`${field}Hint`)),
        draft[field].map((row, index) => h('div', { key: index, style: { ...rowStyle, marginTop: index === 0 ? 4 : 0 } },
          h('input', {
            type: 'text',
            placeholder: t('rowKey'),
            value: row.key,
            disabled,
            onChange: (e) => setRow(field, index, { key: e.target.value }),
            style: rowInputStyle,
          }),
          h('input', {
            type: 'text',
            placeholder: t('rowValue'),
            value: row.value,
            disabled,
            onChange: (e) => setRow(field, index, { value: e.target.value }),
            style: rowInputStyle,
          }),
          h('button', {
            type: 'button',
            title: t('removeRow'),
            'aria-label': t('removeRow'),
            disabled,
            onClick: () => removeRow(field, index),
            style: { ...buttonStyle, padding: '4px 10px' },
          }, '×'),
        )),
        h('button', {
          type: 'button',
          disabled,
          onClick: () => addRow(field),
          style: { ...buttonStyle, padding: '4px 10px' },
        }, addLabel),
      );

      const argsBlock = () => h('div', { style: { marginBottom: 12 } },
        h('div', { style: labelStyle }, t('args')),
        h('div', { style: hintStyle }, t('argsHint')),
        draft.args.map((arg, index) => h('div', { key: index, style: { ...rowStyle, marginTop: index === 0 ? 4 : 0 } },
          h('input', {
            type: 'text',
            placeholder: `${t('argLabel')} ${index + 1}`,
            value: arg,
            disabled,
            onChange: (e) => setArg(index, e.target.value),
            style: rowInputStyle,
          }),
          h('button', {
            type: 'button',
            title: t('removeRow'),
            'aria-label': t('removeRow'),
            disabled,
            onClick: () => removeArg(index),
            style: { ...buttonStyle, padding: '4px 10px' },
          }, '×'),
        )),
        h('button', {
          type: 'button',
          disabled,
          onClick: addArg,
          style: { ...buttonStyle, padding: '4px 10px' },
        }, t('addArg')),
      );

      const transportSelect = h('select', {
        value: draft.transport,
        disabled,
        onChange: (e) => setDraftField('transport', e.target.value),
        style: inputStyle,
      },
        h('option', { value: 'streamable-http' }, t('transportUrl')),
        h('option', { value: 'stdio' }, t('transportStdio')),
      );

      const sections = [fieldBlock('transport', transportSelect)];
      if (draft.transport === 'stdio') {
        sections.push(fieldBlock('command', h('input', {
          type: 'text',
          value: draft.command,
          disabled,
          onChange: (e) => setDraftField('command', e.target.value),
          style: inputStyle,
        })));
        sections.push(argsBlock());
        sections.push(keyValueRows('env', t('addEnv')));
        sections.push(fieldBlock('cwd', h('input', {
          type: 'text',
          value: draft.cwd,
          disabled,
          onChange: (e) => setDraftField('cwd', e.target.value),
          style: inputStyle,
        })));
      } else {
        sections.push(fieldBlock('url', h('input', {
          type: 'text',
          value: draft.url,
          disabled,
          onChange: (e) => setDraftField('url', e.target.value),
          style: inputStyle,
        })));
        sections.push(keyValueRows('headers', t('addHeader')));
      }

      const messageColor = message === t('saved')
        ? 'var(--dsw-alias-state-success-primary)'
        : 'var(--dsw-alias-state-error-primary)';

      return h('form', {
        onSubmit: save,
        style: { display: 'block', padding: '4px 0 12px', color: 'var(--dsw-alias-label-primary)', fontSize: 13, lineHeight: 1.5 },
      },
        sections,
        message ? h('div', { style: { marginBottom: 8, color: messageColor } }, message) : null,
        !writable ? h('div', { style: { marginBottom: 8, ...hintStyle } }, t('readOnly')) : null,
        h('div', { style: { display: 'flex', gap: 8, marginTop: 12 } },
          h('button', {
            type: 'submit',
            disabled: disabled,
            style: { ...buttonStyle, background: 'var(--dsw-alias-brand-primary)', color: 'var(--dsw-alias-bg-base)', borderColor: 'transparent' },
          }, saving ? t('saving') : t('save')),
          h('button', {
            type: 'button',
            disabled: disabled,
            onClick: resetAll,
            style: buttonStyle,
          }, t('reset'))
        )
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }));
        ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: 'dsh-plugin-splash-valtz#splash-memory-manager',
          locale: NS,
        }, SplashSettingsPage)));
        ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: 'dsh-plugin-splash-valtz#splash-memory-mcp',
          locale: NS,
        }, McpSettingsPage)));
      },
    };
  },
});
