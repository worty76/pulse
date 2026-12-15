import fs from 'node:fs';
const r = (p) => fs.readFileSync(p, 'utf8');
const b64 = (p) => fs.readFileSync(p).toString('base64');
const fonts = `@font-face{font-family:'Geist';src:url(data:font/woff2;base64,${b64('node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2')}) format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:'Geist Mono';src:url(data:font/woff2;base64,${b64('node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2')}) format('woff2');font-weight:100 900;font-display:swap}`;
const app = ['src/lib/stats.js', 'src/data/seed.js', 'src/lib/store.js', 'src/ui/core.js', 'src/ui/today.js', ...['goals', 'habits', 'history', 'insights', 'journal'].map((n) => `src/ui/${n}.js`).filter(fs.existsSync), 'src/ui/overlays.js', 'src/ui/shell.js'];
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const out = `<!DOCTYPE html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>PULSE — your personal execution system</title><meta name="theme-color" content="#101214">
<style>${fonts}\n${r('src/styles.css')}</style></head>
<body><div id="root"></div>
<script>${safe(r('node_modules/react/umd/react.production.min.js'))}</script>
<script>${safe(r('node_modules/react-dom/umd/react-dom.production.min.js'))}</script>
<script>${safe(r('node_modules/htm/dist/htm.umd.js'))}</script>
<script>try{var t=JSON.parse(localStorage.getItem('pulse.v1')||'{}').theme;if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
<script>${app.map((f) => safe(r(f)).replace(/^\s*if \(typeof module[^\n]*$/m, (m) => m)).join('\n;\n')}</script>
</body></html>`;
fs.writeFileSync('dist/index.html', out);
console.log('dist/index.html', (out.length / 1024).toFixed(0) + ' KB');
