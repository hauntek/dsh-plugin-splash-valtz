import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function loadSchemastery() {
  try {
    const mod = await import('@deepseek-ai/schemastery');
    if (mod?.default) return mod.default;
  } catch {}
  const resources = process.resourcesPath ?? join(dirname(dirname(process.execPath)), 'Resources');
  const candidates = [
    join(resources, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.mjs'),
    '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/schemastery/lib/index.mjs',
  ];
  for (const candidate of candidates) {
    try {
      const mod = await import(pathToFileURL(candidate).href);
      if (mod?.default) return mod.default;
    } catch {}
  }
  return null;
}

export const z = await loadSchemastery();
