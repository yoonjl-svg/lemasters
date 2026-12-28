// 소리 파일: 코드가 부르는 이름이 모두 있는지, 형식이 풀 수 있는 것인지 (없는 이름은 소리 없이 지나가 알아채기 어렵다)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'assets', 'foley');
const files = readdirSync(dir).filter((f) => f.endsWith('.wav')).map((f) => f.slice(0, -4));
const code = readFileSync(join(root, 'client', 'sound.ts'), 'utf8');

describe('소리 파일', () => {
  it('코드가 부르는 이름이 모두 있다', () => {
    const names = [...code.matchAll(/foley\(c, '([^']+)'/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(20);
    // 이름을 지어 부르는 것들
    names.push('hit-small-01', 'hit-small-02', 'hit-small-03', 'hit-big-01', 'hit-big-02', 'paper-slide-01', 'paper-slide-02', 'paper-slide-03');
    names.push('toss-heads', 'toss-tails', 'toss-heads-short', 'toss-tails-short', 'coin-first', 'coin-last', 'land-normal', 'land-heavy');
    expect(names.filter((n) => !files.includes(n))).toEqual([]);
  });
  it('머리 44바이트, 모노 16비트, 48kHz나 24kHz', () => {
    for (const f of files) {
      const b = readFileSync(join(dir, `${f}.wav`));
      const head = [b.toString('ascii', 0, 4), b.toString('ascii', 36, 40), b.readUInt16LE(22), b.readUInt16LE(34)];
      expect([f, ...head]).toEqual([f, 'RIFF', 'data', 1, 16]);
      expect([f, [48000, 24000].includes(b.readUInt32LE(24))]).toEqual([f, true]);
    }
  });
});
