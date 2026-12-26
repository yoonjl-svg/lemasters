// iOS 앱(Capacitor)에 넣을 웹 묶음: dist/game.html 하나를 dist/ios-web/index.html로 (2026-12-04).
// 웹앱(PWA)과 달리 서비스 워커·새 판 받기를 넣지 않는다: 앱의 판은 앱스토어(TestFlight)로 바뀐다.
// 사용: npm run build && npm run ios:web && npx cap sync ios
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'ios-web');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
copyFileSync(join(root, 'dist', 'game.html'), join(out, 'index.html'));
for (const f of ['ember-60.mp4', 'ember-120.mp4']) copyFileSync(join(root, 'assets/intro', f), join(out, f));
console.log('dist/game.html → dist/ios-web/index.html');
