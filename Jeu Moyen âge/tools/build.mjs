/**
 * Assemble src/ en un seul fichier jouable : dist/index.html.
 * Chaque module ES devient une fonction ; le code reste lisible (pas de minification).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');

function bundle(entry) {
  const done = new Map(), order = [], exportsOf = {}, wanted = [];
  const visit = (file) => {
    if (done.has(file)) return;
    done.set(file, true);
    let code = readFileSync(file, 'utf8');
    const id = (path) => relative(src, path);
    code = code.replace(/^import\s*\{([\s\S]*?)\}\s*from\s*'(.+?)';?$/gm, (_, names, path) => {
      const target = resolve(dirname(file), path);
      visit(target);
      for (const n of names.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) wanted.push([id(file), id(target), n]);
      return `const {${names.replace(/\s+as\s+/g, ': ')}} = modules['${id(target)}'];`;
    });
    const exported = [];
    code = code.replace(/^export\s*\{([^}]*)\};?$/gm, (_, names) => { exported.push(...names.split(',').map((n) => n.trim()).filter(Boolean)); return ''; });
    code = code.replace(/^export\s+((?:async\s+)?(?:const|let|function|class)\s+([\w$]+))/gm, (_, head, name) => { exported.push(name); return head; });
    if (/^\s*(import|export)\s/m.test(code)) throw new Error(`Import ou export non pris en charge dans ${id(file)}`);
    exportsOf[id(file)] = exported;
    order.push(`// ===== ${id(file)} =====\nmodules['${id(file)}'] = (() => {\n${code}\nreturn { ${exported.join(', ')} };\n})();`);
  };
  visit(join(src, entry));
  // Un nom importé mais absent vaudrait `undefined` en silence dans la page.
  for (const [from, to, name] of wanted) if (!exportsOf[to].includes(name)) throw new Error(`${from} importe « ${name} », que ${to} n'exporte pas (une seule déclaration par export).`);
  return `'use strict';\nconst modules = {};\n${order.join('\n\n')}`;
}

export function build() {
  const html = readFileSync(join(src, 'index.html'), 'utf8')
    .replace('/*STYLES*/', () => readFileSync(join(src, 'styles.css'), 'utf8'))
    .replace('/*SCRIPT*/', () => bundle('ui/app.js').replace(/<\/script/gi, '<\\/script'));
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'dist/index.html'), html);
  return html;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = build();
  console.log(`dist/index.html : ${(html.length / 1024).toFixed(0)} Ko`);
}
