import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await build({
  entryPoints: [join(root, 'src/content.ts'), join(root, 'src/background.ts')],
  bundle: true,
  outdir: dist,
  format: 'iife',
  target: ['firefox140'],
  legalComments: 'none',
  logLevel: 'info',
});
await copyFile(join(root, 'manifest.json'), join(dist, 'manifest.json'));
await copyFile(join(root, 'assets/icon.svg'), join(dist, 'icon.svg'));
