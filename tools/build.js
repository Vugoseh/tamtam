// Builds app.js (the file phones load) from src/polyfills.js + src/app.js.
// The output is plain ES5, so it also runs on older Android and iPhone browsers.
// Usage, from the project folder:  npm install  then  npm run build
const fs = require('fs');
const path = require('path');
const swc = require('@swc/core');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const poly = fs.readFileSync(path.join(root, 'src/polyfills.js'), 'utf8');

const out = swc.transformSync(src, {
  filename: 'app.js',
  sourceMaps: false,
  jsc: { parser: { syntax: 'ecmascript' }, target: 'es5', loose: true, externalHelpers: false, minify: { compress: true, mangle: true } },
  minify: true,
  isModule: false
});
const header = '/* TAMTAM. Built file: do not edit. Edit src/app.js, then run "npm run build". */\n';
fs.writeFileSync(path.join(root, 'app.js'), header + poly + '\n' + out.code + '\n');
console.log('app.js written:', fs.statSync(path.join(root, 'app.js')).size, 'bytes');
