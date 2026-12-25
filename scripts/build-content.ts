import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileContent } from './content/compiler.ts';

const rootDir = fileURLToPath(new URL('..', import.meta.url));

try {
  const result = compileContent({
    contentDir: join(rootDir, 'content'),
    generatedDir: join(rootDir, '.generated'),
    publicPostsDir: join(rootDir, 'public', 'p'),
  });
  console.log(`[content] 已编译 ${result.posts.length} 篇文章`);
} catch (error) {
  const message = error instanceof Error ? error.message : '内容编译失败';
  console.error(`[content] ${message}`);
  process.exitCode = 1;
}
