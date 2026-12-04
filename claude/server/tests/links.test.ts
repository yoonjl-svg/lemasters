import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP_BUNDLE_ID, linkEnv, linkRoute } from '../links';

describe('초대 링크 안내 페이지와 앱 연결 파일', () => {
  it('앱이 나오기 전: /m/코드는 코드 복사 → 홈 화면 앱에서 붙여넣기 안내, 설치·웹 링크, 미리보기용 og 태그', () => {
    const r = linkRoute('/m/abcdef', linkEnv({ WEB_URL: 'https://web.example/app/index.html' }))!;
    const body = String(r.body);
    expect(r.status).toBe(200);
    expect(body).toContain('id="copy"');
    expect(body).toContain('Materials 초대 코드 ABCDEF');
    expect(body).toContain('href="https://web.example/app/"');
    expect(body).toContain('href="https://web.example/app/index.html#m=ABCDEF"');
    expect(body).not.toContain('location.replace');
    expect(body).toContain('og:title');
    expect(body).toContain('https://web.example/app/icon-512.png');
    expect(body).not.toContain('materials://');
  });
  it('앱이 나온 뒤(APP_LIVE=1): 앱에서 열기(materials://join/코드)와 웹에서 하기 단추, 넘기지 않는다', () => {
    const r = linkRoute('/m/ABCDEF/', linkEnv({ APP_LIVE: '1' }))!;
    expect(String(r.body)).toContain('href="materials://join/ABCDEF"');
    expect(String(r.body)).toContain('#m=ABCDEF');
    expect(String(r.body)).not.toContain('id="copy"');
  });
  it('유니버설 링크 파일은 팀 ID가 있을 때만, 경로는 /m/*', () => {
    expect(linkRoute('/.well-known/apple-app-site-association', linkEnv({}))!.status).toBe(404);
    const r = linkRoute('/.well-known/apple-app-site-association', linkEnv({ APPLE_TEAM_ID: 'TEAM123456' }))!;
    const j = JSON.parse(String(r.body));
    expect(j.applinks.details[0].appIDs).toEqual([`TEAM123456.${APP_BUNDLE_ID}`]);
    expect(j.applinks.details[0].components[0]['/']).toBe('/m/*');
  });
  it('웹 게임은 이 서버의 /play/에서: 정해 둔 파일만, 초대 페이지는 /play/index.html#m=코드로 넘긴다', () => {
    const dir = mkdtempSync(join(tmpdir(), 'webapp-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html>game');
    const e = linkEnv({ WEB_DIR: dir });
    expect(linkRoute('/play', e)!.headers!.location).toBe('/play/');
    const idx = linkRoute('/play/', e)!;
    expect(idx.status).toBe(200);
    expect(String(idx.body)).toBe('<!doctype html>game');
    expect(linkRoute('/play/secret.txt', e)!.status).toBe(404);
    expect(linkRoute('/play/icon-512.png', e)!.status).toBe(404);
    const page = String(linkRoute('/m/ABCDEF', e, 'https://srv.example')!.body);
    expect(page).toContain('href="/play/index.html#m=ABCDEF"');
    expect(page).toContain('href="/play/"');
    expect(page).toContain('https://srv.example/play/icon-512.png');
  });
  it('다른 경로나 잘못된 코드는 맡지 않는다', () => {
    expect(linkRoute('/m/abc', linkEnv({}))).toBeNull();
    expect(linkRoute('/x', linkEnv({}))).toBeNull();
    expect(linkRoute('/m/<scrip', linkEnv({}))).toBeNull();
  });
});
