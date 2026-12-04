// 친구 대전 서버 (Node.js + WebSocket, 2026-12-04). 방 관리와 판정은 room.ts.
// 개발: npm run server   (기본 포트 8787, PORT로 바꾼다)
// 배포: npm run server:build → dist-server/server.mjs 하나를 node로 돌린다 (ws만 필요)
import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { linkEnv, linkRoute } from './links';
import { Lobby } from './room';

const port = Number(process.env.PORT ?? 8787);
const lobby = new Lobby();
const links = linkEnv(process.env);

const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    // playing: 지금 두고 있는 판 수 (배포 전에 0인지 본다: scripts/deploy-server.sh)
    const playing = [...lobby.rooms.values()].filter((r) => r.status === 'playing').length;
    res.end(JSON.stringify({ ok: true, rooms: lobby.rooms.size, playing }));
    return;
  }
  // 초대 링크 안내 페이지와 iOS 유니버설 링크 파일 (links.ts)
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
  const host = one(req.headers['x-forwarded-host']) || one(req.headers.host);
  const proto = one(req.headers['x-forwarded-proto']) || (/^(localhost|127\.)/.test(host) ? 'http' : 'https');
  const r = linkRoute(new URL(req.url ?? '/', 'http://x').pathname, links, host ? `${proto}://${host}` : '');
  if (r) {
    res.writeHead(r.status, { 'content-type': r.type, 'cache-control': 'no-store', ...r.headers });
    res.end(r.body);
    return;
  }
  res.writeHead(404);
  res.end();
});

// 턴제라 메시지는 작고 드물다. 한 걸음에 사건마다의 화면이 들어가 반복이 많으므로 압축한다
const wss = new WebSocketServer({ server: http, maxPayload: 32 * 1024, perMessageDeflate: { threshold: 1024 } });

wss.on('connection', (ws: WebSocket) => {
  const conn = lobby.connect((msg) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  });
  let alive = true;
  ws.on('pong', () => (alive = true));
  const beat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 20_000);
  ws.on('message', (data) => {
    let m: unknown;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    try {
      conn.receive(m);
    } catch (e) {
      console.error('처리 오류', e);
    }
  });
  ws.on('close', () => {
    clearInterval(beat);
    conn.close();
  });
});

setInterval(() => lobby.tick(Date.now()), 1000);
http.listen(port, () => console.log(`머티리얼즈 대전 서버: ws://localhost:${port}`));
