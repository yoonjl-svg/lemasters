// 웹앱 올리기: 빌드한 dist/webapp을 저장소의 webapp/ 폴더로 옮긴다.
// 커밋해서 올리면 휴대폰에서 아래 주소로 열고 홈 화면에 설치할 수 있다 (githack이 GitHub 파일을 HTTPS로 내준다).
//   https://raw.githack.com/yoonjl-svg/lemasters/<브랜치>/claude/webapp/index.html
// 사용: npm run build && npm run webapp-publish && git add webapp && git commit
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
rmSync(join(root, 'webapp'), { recursive: true, force: true });
cpSync(join(root, 'dist', 'webapp'), join(root, 'webapp'), { recursive: true });
console.log('dist/webapp → webapp/ (커밋하고 올리면 웹앱 주소가 새 판으로 바뀐다)');
