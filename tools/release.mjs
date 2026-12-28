// Run before every push: node tools/release.mjs
// Stamps index.html and sw.js with a version made from the files themselves, so phones always load a matching set.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8'), write = (f, t) => writeFileSync(new URL(f, root), t);
let page = read('index.html').replace(/(href|src)="((?:css|js)\/[^"?]+)(?:\?v=\w+)?"/g, '$1="$2"');
const files = [...page.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map(m => m[1]);
const worker = read('sw.js').replace(/const VERSION = '.*?';/, "const VERSION = '';").replace(/const APP = \[.*?\];/s, 'const APP = [];');
const v = createHash('sha256').update(page + worker + files.map(read).join('')).digest('hex').slice(0, 10);
write('index.html', page.replace(/(href|src)="((?:css|js)\/[^"]+)"/g, `$1="$2?v=${v}"`));
write('sw.js', worker.replace("const VERSION = '';", `const VERSION = '${v}';`).replace('const APP = [];', `const APP = [${files.map(f => `'${f}'`).join(', ')}];`));
console.log(`Version ${v}, ${files.length} files`);
