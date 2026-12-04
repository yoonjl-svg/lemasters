// 친구 대전 연결 (2026-12-04): 대전 서버와 WebSocket 하나.
// 끊기면 0.5초부터 두 배씩(최대 8초) 기다렸다 다시 잇고, 이을 때마다 onOpen을 부른다 (화면은 그때 '이어 하기'를 보낸다).
// 끊긴 동안 보낸 메시지는 모아 두었다가 이어지면 보낸다.
import type { ClientMsg, ServerMsg } from '../server/room';

export class Net {
  private ws: WebSocket | null = null;
  private queue: ClientMsg[] = [];
  private closed = false;
  private tries = 0;
  private beat: number | undefined;

  constructor(
    readonly url: string,
    private onMsg: (m: ServerMsg) => void,
    private onOpen: (again: boolean) => void,
    private onDown: () => void,
  ) {}

  open(): void {
    this.closed = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.retry();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      const again = this.tries > 0;
      this.tries = 0;
      this.onOpen(again);
      for (const m of this.queue.splice(0)) ws.send(JSON.stringify(m));
      // 휴대폰 망이나 중간 장비가 조용한 연결을 끊지 않게
      this.beat = window.setInterval(() => this.send({ t: 'ping' }), 25_000);
    };
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      this.onMsg(m);
    };
    ws.onclose = () => {
      clearInterval(this.beat);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closed) return;
      this.onDown();
      this.retry();
    };
    ws.onerror = () => ws.close();
  }

  private retry(): void {
    const wait = Math.min(8000, 500 * 2 ** this.tries++);
    setTimeout(() => {
      if (!this.closed && !this.ws) this.open();
    }, wait);
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
    else this.queue.push(m);
  }

  close(): void {
    this.closed = true;
    this.queue = [];
    clearInterval(this.beat);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }

  get up(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
