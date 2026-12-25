/**
 * Extracts executable inline <script> tags from prerendered HTML files into
 * content-hashed /_h/inline-<hash>.js files so CSP can enforce script-src 'self'.
 * Strips `async` from type="module" scripts so React 19 hydration matches markers.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;

const JAVASCRIPT_TYPES = new Set([
  'application/ecmascript',
  'application/javascript',
  'application/x-ecmascript',
  'application/x-javascript',
  'module',
  'text/ecmascript',
  'text/javascript',
]);

export type ExternalScript = {
  readonly path: string;
  readonly bytes: number;
};

type ScriptStore = {
  byBody: Map<string, string>;
  byPath: Map<string, string>;
};

function htmlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [path] : [];
  });
}

function scriptType(attrs: string): string | null {
  const match = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(
    attrs,
  );
  if (!match) return null;
  return (match[1] ?? match[2] ?? match[3] ?? '').trim().toLowerCase();
}

function isExecutableInline(attrs: string, body: string): boolean {
  if (!body || /\bsrc\s*=/i.test(attrs)) return false;
  const type = scriptType(attrs);
  if (type === null || type === '') return true;
  const mime = type.split(';', 1)[0]?.trim() ?? '';
  return JAVASCRIPT_TYPES.has(mime);
}

function contentHash(body: string): string {
  return createHash('sha256')
    .update(body, 'utf8')
    .digest('base64url')
    .slice(0, 8);
}

function writeScriptAsset(
  dir: string,
  body: string,
  store: ScriptStore,
): string {
  const cached = store.byBody.get(body);
  if (cached) return cached;
  const name = `inline-${contentHash(body)}.js`;
  const urlPath = `/_h/${name}`;
  const prev = store.byPath.get(urlPath);
  if (prev !== undefined && prev !== body) {
    throw new Error(`内联脚本内容哈希冲突：${name}`);
  }
  const assetsDir = join(dir, '_h');
  const file = join(assetsDir, name);
  mkdirSync(assetsDir, { recursive: true });
  if (existsSync(file) && readFileSync(file, 'utf8') !== body) {
    throw new Error(`内联脚本内容哈希冲突：${name}`);
  }
  writeFileSync(file, body, 'utf8');
  store.byBody.set(body, urlPath);
  store.byPath.set(urlPath, body);
  return urlPath;
}

function normalizeAttrs(attrs: string): string {
  if (scriptType(attrs) !== 'module') return attrs;
  return attrs.replace(
    /\sasync(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?/gi,
    '',
  );
}

export function externalizeInlineScripts(clientDir: string): ExternalScript[] {
  const store: ScriptStore = { byBody: new Map(), byPath: new Map() };
  for (const file of htmlFiles(clientDir)) {
    const html = readFileSync(file, 'utf8');
    const next = html.replace(
      SCRIPT_RE,
      (full, attrs: string, body: string) => {
        if (!isExecutableInline(attrs, body)) return full;
        const src = writeScriptAsset(clientDir, body, store);
        return `<script${normalizeAttrs(attrs)} src="${src}"></script>`;
      },
    );
    if (next !== html) writeFileSync(file, next, 'utf8');
  }
  return [...store.byBody.entries()]
    .map(([body, path]) => ({ path, bytes: Buffer.byteLength(body) }))
    .sort((left, right) => left.path.localeCompare(right.path));
}
