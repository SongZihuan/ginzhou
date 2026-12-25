import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compileMarkdown, countWords } from './markdown.ts';

describe('compileMarkdown', () => {
  it('compiles headings, shifts h1 to h2, and builds toc', () => {
    const result = compileMarkdown(
      '# 一级降级\n\n正文段落。\n\n### 小节一 {#custom}\n\n内容。',
      'demo',
    );
    assert.equal(result.toc.length, 2);
    assert.deepEqual(result.toc[0], {
      id: 'sec-1',
      text: '一级降级',
      depth: 2,
    });
    assert.deepEqual(result.toc[1], {
      id: 'custom',
      text: '小节一',
      depth: 3,
    });
    assert.match(result.html, /<h2 id="sec-1">一级降级<\/h2>/);
    assert.match(result.html, /<h3 id="custom">小节一<\/h3>/);
    assert.doesNotMatch(result.html, /<h1\b/);
  });

  it('strips raw HTML and blocks unsafe protocols', () => {
    const result = compileMarkdown(
      '<script>alert(1)</script>\n\n[坏链接](javascript:alert(1))\n\n[好链接](https://example.com)',
      'demo',
    );
    assert.doesNotMatch(result.html, /<script/i);
    assert.doesNotMatch(result.html, /javascript:/i);
    assert.match(result.html, />坏链接</);
    assert.match(
      result.html,
      /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">好链接<\/a>/,
    );
  });

  it('rewrites relative images and rejects traversal', () => {
    const result = compileMarkdown('![封面](./cover.png)', 'spring');
    assert.deepEqual(result.images, ['cover.png']);
    assert.match(result.html, /src="\/p\/spring\/cover\.png"/);

    assert.throws(() => {
      compileMarkdown('![越界](../secret.png)', 'spring');
    }, /越界/);
  });

  it('highlights fenced code blocks and wraps tables', () => {
    const result = compileMarkdown(
      '```ts\nconst x = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |',
      'demo',
    );
    assert.match(result.html, /<pre class="prose-pre" tabindex="0">/);
    assert.match(result.html, /hljs language-ts/);
    assert.match(result.html, /<div class="prose-table-wrap"><table>/);
  });

  it('counts CJK characters and Latin words accurately', () => {
    assert.equal(countWords('春日游记 Daily in Spring 2026'), 8);
  });

  it('extracts opening preview paragraphs until heading or cap', () => {
    const result = compileMarkdown(
      '> 引言文字\n\n第一段内容。\n\n第二段内容。\n\n## 新章节\n\n章节正文。',
      'demo',
    );
    assert.deepEqual(result.previewParagraphs, [
      '引言文字',
      '第一段内容。',
      '第二段内容。',
    ]);
  });
});
