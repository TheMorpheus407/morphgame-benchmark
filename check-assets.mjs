import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = import.meta.dirname;
const models = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(root, entry.name, 'ASSETS.txt')))
  .map(entry => entry.name).sort();
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && !models.includes(args[0]))) {
  console.error('Usage: node check-assets.mjs [model]\nModels: ' + models.join(', '));
  process.exit(2);
}

for (const model of args.length ? args : models) {
  const dir = join(root, model);
  const files = readFileSync(join(dir, 'ASSETS.txt'), 'utf8').split(/\r?\n/).filter(Boolean);
  if (!files.length) throw new Error('Empty asset list for ' + model);
  const missing = files.filter(file => {
    if (!/^game\/(public\/)?assets\//.test(file) || file.includes('\\') || file.split('/').includes('..')) {
      throw new Error('Invalid asset path in ' + model + '/ASSETS.txt');
    }
    const info = statSync(join(dir, file), { throwIfNoEntry: false });
    return !info?.isFile() || info.size === 0;
  });
  console.log(model + ': ' + (files.length - missing.length) + '/' + files.length + ' files present');
  if (missing.length) {
    process.exitCode = 1;
    console.error('Missing or empty files (' + missing.length + ')');
    for (const file of missing.slice(0, 5)) console.error('  ' + file);
    if (missing.length > 5) console.error('  See ' + model + '/ASSETS.txt for the full list.');
  }
}
