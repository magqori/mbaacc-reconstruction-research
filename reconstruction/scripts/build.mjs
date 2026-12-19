import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(root, 'src');
const distRoot = path.join(root, 'dist');

function listTypeScriptFiles(directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTypeScriptFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

const files = listTypeScriptFiles(srcRoot).sort();
fs.rmSync(distRoot, { recursive: true, force: true });
let built = 0;

for (const file of files) {
  const relative = path.relative(srcRoot, file).replaceAll('\\', '/');
  const source = fs.readFileSync(file, 'utf8');
  const javascript = stripTypeScriptTypes(source, { mode: 'strip', sourceMap: false });
  const outputPath = path.join(distRoot, relative.replace(/\.ts$/, '.js'));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, javascript, 'utf8');
  built += 1;
}

if (built === 0) {
  throw new Error(`No TypeScript sources found under ${srcRoot}`);
}
console.log(`Built ${built} TypeScript modules -> ${path.relative(root, distRoot)}`);
