import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/** Schreibt nach dem Build sw.js mit der Liste aller Dateien und einer Version aus ihrem Inhalt */
export function serviceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'sunfinder-service-worker',
    apply: 'build',
    configResolved: config => {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter(f => f.isFile() && f.name !== 'sw.js')
        .map(f => relative(outDir, join(f.parentPath, f.name)).replaceAll('\\', '/'))
        .sort();
      const template = readFileSync(join(import.meta.dirname, 'sw.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const urls = files.map(f => (f === 'index.html' ? '/' : `/${f}`));
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace("['__FILES__']", JSON.stringify(urls)),
      );
    },
  };
}
