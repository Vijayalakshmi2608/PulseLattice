import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const source = fs.readFileSync(path.join(publicDir, 'app.ts'), 'utf8');
const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    sourceMap: false,
  },
}).outputText;

const html = fs.readFileSync(path.join(root, 'dashboard', 'index.html'), 'utf8')
  .replace('  <script type="module" src="/app.js"></script>', '  <script src="/config.js"></script>\n  <script type="module" src="/app.js"></script>');
const apiBase = JSON.stringify(process.env.VITE_API_BASE_URL ?? '');

fs.writeFileSync(path.join(publicDir, 'app.js'), transpiled);
fs.writeFileSync(path.join(publicDir, 'index.html'), html);
fs.copyFileSync(path.join(root, 'dashboard', 'dashboard.css'), path.join(publicDir, 'dashboard.css'));
fs.writeFileSync(path.join(publicDir, 'config.js'), `globalThis.__PULSE_API_BASE_URL__ = ${apiBase};\n`);
console.log(`[frontend] generated public/index.html, public/app.js, public/dashboard.css; API base ${apiBase ? 'configured' : 'same-origin'}`);
