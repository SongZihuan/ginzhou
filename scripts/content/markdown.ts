/**
 * Build-time Markdown compiler.
 * Parses Markdown into sanitized static HTML, extracts h2/h3 TOC entries,
 * highlights fenced code blocks with highlight.js, rewrites local image URLs
 * to /p/<slug>/, and computes CJK+Latin reading metrics.
 */
import hljs from 'highlight.js/lib/common';
import { marked, type Token, type Tokens } from 'marked';
import type { TocEntry } from './types.ts';

const HEADING_ID_RE = /^(.*?)\s+\{#([A-Za-z0-9._:-]+)\}$/;
const UNSAFE_PROTOCOL_RE = /^(javascript|data|vbscript):/i;
const EXTERNAL_PROTOCOL_RE = /^[a-z][a-z0-9+.-]*:/i;
const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g;
const LATIN_WORD_RE = /[A-Za-z0-9]+(?:['’_-][A-Za-z0-9]+)*/g;

const BLOCK_TYPES = new Set([
  'paragraph',
  'list',
  'blockquote',
  'code',
  'heading',
  'hr',
  'space',
  'html',
  'table',
]);

export type CompiledMarkdown = {
  readonly html: string;
  readonly toc: readonly TocEntry[];
  readonly images: readonly string[];
  readonly wordCount: number;
  readonly readingMinutes: number;
  readonly excerpt: string;
  readonly previewParagraphs: readonly string[];
};

type RenderState = {
  readonly slug: string;
  readonly toc: TocEntry[];
  readonly images: Set<string>;
  readonly usedIds: Set<string>;
  h2Count: number;
  h3Count: number;
};

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHref(href: string): string | null {
  const value = href.trim();
  if (!value || UNSAFE_PROTOCOL_RE.test(value)) return null;
  return value;
}

function resolveImageSrc(href: string, state: RenderState): string | null {
  const src = href.trim();
  if (!src || UNSAFE_PROTOCOL_RE.test(src)) return null;
  if (src.split(/[\\/]/).includes('..')) {
    throw new Error(`文章 ${state.slug} 配图路径越界：${src}`);
  }
  if (src.startsWith('/') || EXTERNAL_PROTOCOL_RE.test(src)) return src;
  const cleaned = src.replace(/^\.\//, '');
  state.images.add(cleaned);
  return `/p/${state.slug}/${cleaned}`;
}

function highlightCode(text: string, lang?: string): string {
  const language = lang?.trim().split(/\s+/)[0] ?? '';
  if (language && hljs.getLanguage(language)) {
    return hljs.highlight(text, { language, ignoreIllegals: true }).value;
  }
  return escapeHtml(text);
}

function stripHeadingCustomId(text: string): {
  readonly label: string;
  readonly customId: string | null;
} {
  const match = HEADING_ID_RE.exec(text.trim());
  if (!match) return { label: text.trim(), customId: null };
  return { label: (match[1] ?? '').trim(), customId: match[2] ?? null };
}

function uniqueId(base: string, usedIds: Set<string>): string {
  let id = base;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(id);
  return id;
}

function nextHeadingId(
  depth: number,
  customId: string | null,
  state: RenderState,
): string | null {
  if (customId) return uniqueId(customId, state.usedIds);
  if (depth === 2) {
    state.h2Count += 1;
    state.h3Count = 0;
    return uniqueId(`sec-${state.h2Count}`, state.usedIds);
  }
  if (depth === 3) {
    state.h3Count += 1;
    const prefix = state.h2Count > 0 ? `sec-${state.h2Count}` : 'sec-0';
    return uniqueId(`${prefix}-${state.h3Count}`, state.usedIds);
  }
  return null;
}

function renderInlineTextOnly(tokens: readonly Token[] | undefined): string {
  if (!tokens) return '';
  return tokens
    .map((token) => {
      if (token.type === 'html') return '';
      if ('tokens' in token && token.tokens) {
        return renderInlineTextOnly(token.tokens);
      }
      if ('text' in token && typeof token.text === 'string') return token.text;
      return '';
    })
    .join('');
}

function renderLink(token: Tokens.Link, state: RenderState): string {
  const inner = renderInline(token.tokens, state);
  const href = safeHref(token.href);
  if (!href) return inner;
  const titleAttr = token.title ? ` title="${escapeHtml(token.title)}"` : '';
  const externalAttrs = /^https?:\/\//i.test(href)
    ? ' target="_blank" rel="noopener noreferrer"'
    : '';
  return `<a href="${escapeHtml(href)}"${titleAttr}${externalAttrs}>${inner}</a>`;
}

function renderImage(token: Tokens.Image, state: RenderState): string {
  const src = resolveImageSrc(token.href, state);
  if (!src) return escapeHtml(token.text);
  const titleAttr = token.title ? ` title="${escapeHtml(token.title)}"` : '';
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(token.text)}"${titleAttr} loading="lazy" decoding="async">`;
}

function renderSimpleInline(token: Token, state: RenderState): string | null {
  if (token.type === 'strong' && 'tokens' in token) {
    return `<strong>${renderInline(token.tokens, state)}</strong>`;
  }
  if (token.type === 'em' && 'tokens' in token) {
    return `<em>${renderInline(token.tokens, state)}</em>`;
  }
  if (token.type === 'del' && 'tokens' in token) {
    return `<del>${renderInline(token.tokens, state)}</del>`;
  }
  return null;
}

function renderInlineFallback(token: Token, state: RenderState): string {
  if ('tokens' in token && token.tokens) {
    return renderInline(token.tokens, state);
  }
  if ('text' in token && typeof token.text === 'string') {
    return escapeHtml(token.text);
  }
  return '';
}

function renderInlineKnown(token: Token, state: RenderState): string | null {
  if (token.type === 'html') return '';
  if (token.type === 'br') return '<br>';
  if (token.type === 'codespan' && 'text' in token) {
    return `<code>${escapeHtml(token.text)}</code>`;
  }
  if (token.type === 'image' && 'href' in token) {
    return renderImage(token as Tokens.Image, state);
  }
  if (token.type === 'link' && 'href' in token) {
    return renderLink(token as Tokens.Link, state);
  }
  return renderSimpleInline(token, state);
}

function renderInlineToken(token: Token, state: RenderState): string {
  return renderInlineKnown(token, state) ?? renderInlineFallback(token, state);
}

function renderInline(
  tokens: readonly Token[] | undefined,
  state: RenderState,
): string {
  return (tokens ?? [])
    .map((token) => renderInlineToken(token, state))
    .join('');
}

function renderHeading(token: Tokens.Heading, state: RenderState): string {
  const depth = Math.min(6, Math.max(2, token.depth));
  const rawLabel = renderInlineTextOnly(token.tokens);
  const { label, customId } = stripHeadingCustomId(rawLabel);
  const id = nextHeadingId(depth, customId, state);
  const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
  const inner = renderInline(token.tokens, state).replace(
    /\s*\{#[A-Za-z0-9._:-]+\}\s*$/,
    '',
  );
  if (id && (depth === 2 || depth === 3)) {
    state.toc.push({ id, text: label, depth });
  }
  return `<h${depth}${idAttr}>${inner}</h${depth}>`;
}

function renderList(token: Tokens.List, state: RenderState): string {
  const tag = token.ordered ? 'ol' : 'ul';
  const startAttr =
    token.ordered && typeof token.start === 'number' && token.start !== 1
      ? ` start="${token.start}"`
      : '';
  const items = token.items
    .map((item) => {
      const body = item.tokens
        .map((child) =>
          BLOCK_TYPES.has(child.type)
            ? renderBlock(child, state)
            : renderInlineToken(child, state),
        )
        .join('');
      return `<li>${body}</li>`;
    })
    .join('');
  return `<${tag}${startAttr}>${items}</${tag}>`;
}

function renderCode(token: Tokens.Code): string {
  const language = token.lang?.trim().split(/\s+/)[0] ?? '';
  const cls = language ? `hljs language-${escapeHtml(language)}` : 'hljs';
  return `<pre class="prose-pre" tabindex="0"><code class="${cls}">${highlightCode(token.text, language)}</code></pre>`;
}

function renderTableCell(
  tag: 'th' | 'td',
  cell: Tokens.TableCell,
  state: RenderState,
): string {
  const alignAttr = cell.align ? ` style="text-align:${cell.align}"` : '';
  return `<${tag}${alignAttr}>${renderInline(cell.tokens, state)}</${tag}>`;
}

function renderTable(token: Tokens.Table, state: RenderState): string {
  const head = token.header
    .map((cell) => renderTableCell('th', cell, state))
    .join('');
  const rows = token.rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => renderTableCell('td', cell, state)).join('')}</tr>`,
    )
    .join('');
  return `<div class="prose-table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderStructuredBlock(
  token: Token,
  state: RenderState,
): string | null {
  if (token.type === 'code' && 'text' in token) {
    return renderCode(token as Tokens.Code);
  }
  if (token.type === 'heading' && 'depth' in token) {
    return renderHeading(token as Tokens.Heading, state);
  }
  if (token.type === 'list' && 'items' in token) {
    return renderList(token as Tokens.List, state);
  }
  if (token.type === 'table' && 'header' in token) {
    return renderTable(token as Tokens.Table, state);
  }
  return null;
}

function renderBlock(token: Token, state: RenderState): string {
  if (token.type === 'space' || token.type === 'html') return '';
  if (token.type === 'hr') return '<hr>';
  if (token.type === 'paragraph') {
    return `<p>${renderInline(token.tokens, state)}</p>`;
  }
  if (token.type === 'blockquote') {
    const inner = (token.tokens ?? [])
      .map((child) => renderBlock(child, state))
      .join('');
    return `<blockquote>${inner}</blockquote>`;
  }
  return renderStructuredBlock(token, state) ?? renderInlineToken(token, state);
}

function tokenPlainText(token: Token): string {
  if (token.type === 'html' || token.type === 'code') return '';
  if (token.type === 'paragraph' || token.type === 'heading') {
    return renderInlineTextOnly(token.tokens);
  }
  if (token.type === 'blockquote') {
    return extractPlainText(token.tokens ?? []);
  }
  if (token.type === 'list' && 'items' in token) {
    return (token as Tokens.List).items
      .map((item) => extractPlainText(item.tokens))
      .join(' ');
  }
  return '';
}

function extractPlainText(tokens: readonly Token[]): string {
  return tokens
    .map(tokenPlainText)
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text: string): number {
  const cjk = text.match(CJK_RE)?.length ?? 0;
  const withoutCjk = text.replace(CJK_RE, ' ');
  const latin = withoutCjk.match(LATIN_WORD_RE)?.length ?? 0;
  return cjk + latin;
}

export function buildExcerpt(text: string, maxLength = 120): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}…`;
}

function collectBlockParagraphs(token: Token): string[] {
  if (token.type === 'paragraph') {
    const text = renderInlineTextOnly(token.tokens).replace(/\s+/g, ' ').trim();
    return text ? [text] : [];
  }
  if (token.type === 'blockquote') {
    const text = extractPlainText(token.tokens ?? []);
    return text ? [text] : [];
  }
  return [];
}

function canAppendPreview(
  current: readonly string[],
  total: number,
  nextLength: number,
  maxChars: number,
  maxParagraphs: number,
): boolean {
  if (current.length >= maxParagraphs) return false;
  if (current.length > 0 && total + nextLength > maxChars) return false;
  return true;
}

export function extractPreviewParagraphs(
  tokens: readonly Token[],
  maxChars = 480,
  maxParagraphs = 5,
): string[] {
  const result: string[] = [];
  let total = 0;
  for (const token of tokens) {
    if (token.type === 'heading' && result.length > 0) break;
    const paragraphs = collectBlockParagraphs(token);
    for (const text of paragraphs) {
      if (
        !canAppendPreview(result, total, text.length, maxChars, maxParagraphs)
      ) {
        return result;
      }
      result.push(text);
      total += text.length;
    }
  }
  return result;
}

export function compileMarkdown(
  markdown: string,
  slug: string,
): CompiledMarkdown {
  const tokens = marked.lexer(markdown);
  const state: RenderState = {
    slug,
    toc: [],
    images: new Set(),
    usedIds: new Set(),
    h2Count: 0,
    h3Count: 0,
  };
  const html = tokens
    .map((token) => renderBlock(token, state))
    .filter(Boolean)
    .join('\n');
  const plainText = extractPlainText(tokens);
  const wordCount = countWords(plainText);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 400));
  const excerpt = buildExcerpt(plainText);
  const previewParagraphs = extractPreviewParagraphs(tokens);
  return {
    html,
    toc: state.toc,
    images: [...state.images],
    wordCount,
    readingMinutes,
    excerpt,
    previewParagraphs,
  };
}
