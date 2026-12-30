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
  it('가속기는 무엇을 뽑든 같은 시간을 돌고, 긴 음의 길이가 그 시간과 같다', () => {
    const fxCode = readFileSync(join(root, 'client', 'drawfx.ts'), 'utf8');
    // 커먼은 언커먼처럼 한 칸만 오른다
    const total = ['C', 'UC', 'R', 'U'].map((r, k) => {
      const top = Math.max(0, k - 1);
      const m = fxCode.match(new RegExp(`\\n  ${r}: \\{ spin: (\\d+), climb: (\\d+), hold: (\\d+),`))!;
      return Number(m[1]) + top * Number(m[2]) + Number(m[3]);
    });
    expect(total).toEqual([total[0], total[0], total[0], total[0]]);
    const b = readFileSync(join(dir, 'charge.wav'));
    // 파일에는 도는 시간 뒤로 0.2초가 더 있다
    expect((b.length - 44) / 2 / b.readUInt32LE(24)).toBeCloseTo(total[0] / 1000 + 0.2, 1);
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
