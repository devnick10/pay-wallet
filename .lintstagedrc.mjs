import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = process.cwd();

function findWorkspace(file) {
  let dir = resolve(root, dirname(file));
  while (dir.startsWith(root + sep)) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest)) {
      const { name } = JSON.parse(readFileSync(manifest, 'utf8'));
      if (name && name !== 'paytm-app') return dir;
    }
    dir = dirname(dir);
  }
  return null;
}

function hasEslintConfig(dir) {
  return [
    'eslint.config.js',
    'eslint.config.mjs',
    'eslint.config.cjs',
    '.eslintrc',
    '.eslintrc.js',
    '.eslintrc.cjs',
    '.eslintrc.json',
  ].some((name) => existsSync(join(dir, name)));
}

function eslintCommands(filenames) {
  const groups = new Map();
  for (const file of filenames) {
    const cwd = findWorkspace(file);
    if (!cwd || !hasEslintConfig(cwd)) continue;
    const files = groups.get(cwd) ?? [];
    files.push(relative(cwd, resolve(root, file)));
    groups.set(cwd, files);
  }
  return [...groups].map(
    ([cwd, files]) =>
      `yarn --cwd ${JSON.stringify(relative(root, cwd))} eslint --fix ${files.map((file) => JSON.stringify(file)).join(' ')}`,
  );
}

export default {
  '*.{js,jsx,ts,tsx,mjs,cjs}': [eslintCommands, 'prettier --write'],
  '*.{json,md,css,scss,yaml,yml}': 'prettier --write',
};
