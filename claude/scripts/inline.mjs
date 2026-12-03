// vite 빌드 결과를 파일 하나로 합친다.
// dist/game.html      : 그대로 열 수 있는 단일 HTML
// dist/artifact.html  : 문서 뼈대 없이 내용만 담은 판 (공유 페이지용)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
let html = readFileSync(join(dist, 'index.html'), 'utf8');

const scripts = [];
html = html.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>\s*/g, (_, src) => {
  scripts.push(readFileSync(join(dist, src), 'utf8').replace(/<\/script/gi, '<\\/script'));
  return '';
});
const styles = [];
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">\s*/g, (_, href) => {
  styles.push(readFileSync(join(dist, href), 'utf8'));
  return '';
});

const styleTag = `<style>\n${styles.join('\n')}\n</style>`;
const scriptTag = `<script type="module">\n${scripts.join('\n')}\n</script>`;
// 바꿀 글을 함수로 넘긴다: 압축된 JS에 `$&` 같은 글자가 있으면 문자열로 넘길 때 '찾은 글자'로 바뀌어 코드가 깨진다 (2026-12-03)
const full = html.replace('</head>', () => `${styleTag}\n</head>`).replace('</body>', () => `${scriptTag}\n</body>`);
writeFileSync(join(dist, 'game.html'), full);

const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
  .replace(/<meta charset[^>]*>\s*/, '')
  .replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
writeFileSync(join(dist, 'artifact.html'), `${head.trim()}\n${styleTag}\n${body.trim()}\n${scriptTag}\n`);
console.log(`game.html ${(full.length / 1024).toFixed(0)}KB, artifact.html 작성`);
