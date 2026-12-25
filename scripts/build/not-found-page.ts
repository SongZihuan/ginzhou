import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export function placeNotFoundPage(clientDir: string): void {
  const prerendered = join(clientDir, '404', 'index.html');
  if (!existsSync(prerendered)) {
    throw new Error('构建产物缺少预渲染页面 404/index.html');
  }
  renameSync(prerendered, join(clientDir, '404.html'));
  rmSync(join(clientDir, '404'), { recursive: true, force: true });
  rmSync(join(clientDir, '__spa-fallback.html'), { force: true });
}
