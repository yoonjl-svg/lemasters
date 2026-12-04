import { describe, expect, it } from 'vitest';
import { APP_BUNDLE_ID, linkEnv, linkRoute } from '../links';

describe('초대 링크 안내 페이지와 앱 연결 파일', () => {
  it('앱이 나오기 전: /m/코드는 웹 게임(#m=코드)으로 바로 넘기고, 미리보기용 og 태그를 둔다', () => {
    const r = linkRoute('/m/abcdef', linkEnv({ WEB_URL: 'https://web.example/app/index.html' }))!;
    expect(r.status).toBe(200);
    expect(r.body).toContain('location.replace("https://web.example/app/index.html#m=ABCDEF")');
    expect(r.body).toContain('og:title');
    expect(r.body).toContain('https://web.example/app/icon-512.png');
    expect(r.body).not.toContain('materials://');
  });
  it('앱이 나온 뒤(APP_LIVE=1): 앱에서 열기(materials://join/코드)와 웹에서 하기 단추, 넘기지 않는다', () => {
    const r = linkRoute('/m/ABCDEF/', linkEnv({ APP_LIVE: '1' }))!;
    expect(r.body).toContain('href="materials://join/ABCDEF"');
    expect(r.body).toContain('#m=ABCDEF');
    expect(r.body).not.toContain('location.replace');
  });
  it('유니버설 링크 파일은 팀 ID가 있을 때만, 경로는 /m/*', () => {
    expect(linkRoute('/.well-known/apple-app-site-association', linkEnv({}))!.status).toBe(404);
    const r = linkRoute('/.well-known/apple-app-site-association', linkEnv({ APPLE_TEAM_ID: 'TEAM123456' }))!;
    const j = JSON.parse(r.body);
    expect(j.applinks.details[0].appIDs).toEqual([`TEAM123456.${APP_BUNDLE_ID}`]);
    expect(j.applinks.details[0].components[0]['/']).toBe('/m/*');
  });
  it('다른 경로나 잘못된 코드는 맡지 않는다', () => {
    expect(linkRoute('/m/abc', linkEnv({}))).toBeNull();
    expect(linkRoute('/x', linkEnv({}))).toBeNull();
    expect(linkRoute('/m/<scrip', linkEnv({}))).toBeNull();
  });
});
