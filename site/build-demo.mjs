// GitHub Pages용 체험판을 ../docs에 만듦: node build-demo.mjs
import fs from 'node:fs';
const at = f => new URL(f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8');
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('못 찾음: ' + a); return s.replace(a, () => b); };
const seed = JSON.parse(read('src/seed.json')).filter(s => s.day === null || s.day < 7);
let h = read('src/index.html');
h = swap(h, '<!--head-->', '<title>평균일까 체험판</title><meta name="robots" content="noindex"><meta name="description" content="나만 이런가 싶을 때, 물어보고 투표하는 곳"><meta property="og:title" content="평균일까"><meta property="og:description" content="나만 이런가 싶을 때, 물어보고 투표하는 곳 (체험판)">');
h = swap(h, 'href="/style.css"', 'href="style.css"');
h = swap(h, 'class="logo" href="/"', 'class="logo" href="#/"');
h = swap(h, '<main id="app">', '<p class="w trial">체험판이에요. 내가 쓴 글과 투표는 이 브라우저에만 남고, 다른 사람에게는 보이지 않아요.</p>\n<main id="app">');
h = h.replace(/<p class="mock">.*?<\/p>/, '<p class="mock">만들고 있는 사이트의 체험판이에요. 투표 결과에는 내 답만 들어가요.</p>');
h = swap(h, '<script src="/app.js"></script>', '<script src="demo.js"></script>\n<script src="app.js"></script>');
fs.mkdirSync(at('../docs'), { recursive: true });
fs.writeFileSync(at('../docs/index.html'), h);
fs.writeFileSync(at('../docs/demo.js'), 'const SEED = ' + JSON.stringify(seed) + ';\n' + read('demo.js'));
fs.writeFileSync(at('../docs/app.js'), read('public/app.js'));
fs.writeFileSync(at('../docs/style.css'), read('public/style.css') + '.trial{margin-top:12px;font-size:15px;color:var(--soft)}\n');
fs.writeFileSync(at('../docs/.nojekyll'), '');
