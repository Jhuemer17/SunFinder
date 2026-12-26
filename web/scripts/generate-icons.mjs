// Erzeugt die PNG-Icons aus docs/design/icon.svg. Aufruf: npm run icons
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const svg = await readFile(fileURLToPath(new URL('../../docs/design/icon.svg', import.meta.url)));
const out = name => fileURLToPath(new URL(`../public/icons/${name}`, import.meta.url));

// Das Motiv ist randlos und liegt im sicheren Bereich, taugt also unverändert auch als maskable Icon.
for (const [name, size] of [['icon-180.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
  await sharp(svg, { density: 72 * (size / 1024) * 2 }).resize(size, size).png({ compressionLevel: 9 }).toFile(out(name));
  console.log(name);
}
// Favicon mit runden Ecken, weil der Browser-Tab nicht selbst rundet
await writeFile(out('favicon.svg'), svg.toString().replace('<rect width="1024" height="1024"', '<rect width="1024" height="1024" rx="230"').replace('d="M0 890C250 775 774 775 1024 890V1024H0Z"', 'd="M0 890C250 775 774 775 1024 890A230 134 0 0 1 794 1024H230A230 134 0 0 1 0 890Z"'));
