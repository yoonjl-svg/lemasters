// 내 정보 (2026-12-20 만든 사람): 이름, 배지(프로필 그림), 전적, 등급, 퀘스트, 메시지(시스템 메시지가 오는 메일함). 기기 안에만 저장한다.
// 경험치(레벨)는 하루 써 보고 없앴다 (만든 사람: 불필요하다, 등급만 둔다).
// 등급: 비기너(돌멩이) · 익스퍼트(구리 덩어리) · 마스터(은 덩어리) · 연금술사(금 덩어리), 각 I~III. 비기너 I에서 시작한다.
// 다음 단계의 조건을 모두 채우면 오른다. 오를 때마다 메시지로 배지가 온다. 퀘스트는 메시지로 와서 수락·거절하고, 수락한 것은 첫 화면에 붙는다.
import { getDef } from '../engine';
import { give, spentSoFar, type Prize } from './collection';

export type Tier = 'beginner' | 'expert' | 'master' | 'alchemist';
export const TIERS: { id: Tier; name: string }[] = [
  { id: 'beginner', name: '비기너' },
  { id: 'expert', name: '익스퍼트' },
  { id: 'master', name: '마스터' },
  { id: 'alchemist', name: '연금술사' },
];
/** 등급 칸 번호(0~11) → 등급과 단계(1~3) */
export const rankOf = (i: number): { tier: Tier; name: string; step: number } => {
  const t = TIERS[Math.min(TIERS.length - 1, Math.floor(i / 3))];
  return { tier: t.id, name: t.name, step: (i % 3) + 1 };
};
export const RANK_COUNT = TIERS.length * 3;

/** 이긴 수 · 진 수 */
export interface WL {
  won: number;
  lost: number;
}
/** 싱글플레이(AI 상대)와 멀티플레이(친구 대전)의 기록 */
export interface Stats {
  single: { played: number; won: number; lost: number };
  multi: { played: number; won: number; lost: number };
  /** 싱글플레이에서 기본 덱(내 덱이 아닌)으로 이긴 수, 세력마다 */
  baseWins: Record<string, number>;
  /** 싱글플레이에서 암흑물질로 이긴 수 */
  darkWins: number;
  /** 싱글플레이에서 Pow 110 이상인 덱으로 이긴 수 */
  powWins: number;
  /** 싱글플레이에서 마스터 이상 상대와 둔 판 수 */
  masterGames: number;
  /** 싱글플레이 덱(세력)마다, AI 캐릭터마다, 멀티플레이 상대 이름마다 (2026-12-20 '내 기록' 창) */
  byDeck: Record<string, WL>;
  byChar: Record<string, WL>;
  vs: Record<string, WL>;
}
interface Store {
  name: string;
  face: string;
  faces: string[];
  rank: number;
  /** 오른 날 (등급 칸 번호 → MM-DD): 등급 편지의 날짜 */
  rankDay: Record<number, string>;
  stats: Stats;
  /** 읽은 편지, 받은 편지 (선물) */
  read: string[];
  got: string[];
  /** 기록한 판 (같은 판을 두 번 세지 않게. 최근 것만) */
  seen: string[];
  /** 퀘스트: 수락한 것(수락할 때의 값에서 센다), 거절한 것, 마친 것 */
  quests: { id: string; base: number }[];
  declined: string[];
  /** 수락했다가 취소한 퀘스트 (다시 수행할 수 없다) */
  cancelled: string[];
  finished: string[];
  /** 따로 부친 편지 (튜토리얼 보상 등. 2026-12-20 만든 사람: 보상은 팝업 말고 메시지함으로) */
  inbox: Mail[];
}

/** 처음 배지: 렌즈 궁수 (유리 궁수) */
export const FIRST_FACE = 'lens_archer';
/** 오르면 받는 배지 (등급 칸 번호 → 카드 그림). 정해진 조건이 있는 단계까지만 */
/** 배지 표 (2026-12-20 만든 사람: 얻는 순서가 얼추 유리 → 강철 → 실리콘 → 플라스틱으로 느껴지게).
 *  배지로 쓰는 유닛: 유리 궁수 · 방패병 · 성기사 · 사제 · 수호자 · 드래곤, 강철 병정 · 기사 · 유니콘 · 초호기,
 *  실리콘 사냥개 · 드론 · 마도사 · 히드라, 플라스틱 인형 · 풍선 거인 · 키메라 · 리바이어던.
 *  렌즈 궁수는 처음부터, 프리즘 드래곤은 아주 특별한 보상으로 따로 둔다 → 세력마다 4개.
 *  등급 단계가 세력을 따른다: 비기너 = 유리, 익스퍼트 = 강철, 마스터 = 실리콘, 연금술사 = 플라스틱.
 *  예외: 효과 배지 셋은 일찍 (렌즈 궁수 처음, 리벳 병정 이리스의 시험 II, 회로 사냥개 비기너 II).
 *  아직 주는 곳이 없는 배지: 거울 방패병 · 프리즘 사제 · 샹들리에 수호자 (유리, 이른 퀘스트 등), 플라스틱 리바이어던, 프리즘 드래곤 */
export const RANK_FACE: Record<number, string> = {
  1: 'circuit_hound', // 비기너 II
  2: 'glass_paladin', // 비기너 III
  3: 'welder_knight', // 익스퍼트 I
  4: 'steam_unicorn', // 익스퍼트 II
  5: 'colossus_prototype', // 익스퍼트 III
  6: 'drone_scout', // 마스터 I
  7: 'wafer_mage', // 마스터 II
  8: 'multicore_hydra', // 마스터 III
  9: 'vinyl_doll', // 연금술사 I
  10: 'balloon_giant', // 연금술사 II
  11: 'polymer_chimera', // 연금술사 III
};
/** 배지가 바뀐 등급 편지는 id를 새로 해, 예전 배지를 이미 받은 사람에게도 새 배지 편지가 다시 온다 (받은 옛 배지는 그대로) */
const RANK_MAIL_REV: Record<number, string> = { 1: 'b', 2: 'b', 3: 'b', 4: 'b', 5: 'b', 6: 'b', 7: 'b' };
export const rankMailId = (i: number): string => `rank-${i}${RANK_MAIL_REV[i] ?? ''}`;
export const POW_GOAL = 110;
const FOUR = ['glass', 'steel', 'silicon', 'plastic'];

const KEY = 'materials-profile';
let store: Store | null = null;
const blank = (): Stats => ({ single: { played: 0, won: 0, lost: 0 }, multi: { played: 0, won: 0, lost: 0 }, baseWins: {}, darkWins: 0, powWins: 0, masterGames: 0, byDeck: {}, byChar: {}, vs: {} });
function load(): Store {
  if (store) return store;
  let s: Partial<Store> = {};
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    /* 저장소를 못 쓰면 빈 것으로 */
  }
  const fresh = !s.name;
  store = {
    name: s.name || `손님 ${1000 + Math.floor(Math.random() * 9000)}`,
    face: s.face || FIRST_FACE,
    faces: s.faces?.length ? s.faces : [FIRST_FACE],
    rank: s.rank ?? 0,
    rankDay: s.rankDay ?? {},
    stats: { ...blank(), ...s.stats },
    read: s.read ?? [],
    got: s.got ?? [],
    seen: s.seen ?? [],
    quests: s.quests ?? [],
    declined: s.declined ?? [],
    cancelled: s.cancelled ?? [],
    finished: s.finished ?? [],
    inbox: s.inbox ?? [],
  };
  if (fresh) save();
  return store;
}
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(load()));
  } catch {
    /* 저장이 막혀도 이번 실행 동안은 쓴다 */
  }
}
const mmdd = (): string => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ── 이름 · 배지 ──
export const myName = (): string => load().name;
export function setName(n: string): void {
  const t = n.replace(/\s+/g, ' ').trim().slice(0, 10);
  if (!t) return;
  load().name = t;
  save();
}
export const myFace = (): string => load().face;
export const myFaces = (): string[] => load().faces;
/** 배지를 얻는다 (이미 있으면 그대로). 얻었으면 true */
export function gainFace(id: string): boolean {
  const s = load();
  if (s.faces.includes(id)) return false;
  s.faces.push(id);
  save();
  return true;
}
/** 배지의 부가 효과 (2026-12-20 만든 사람: 획득할 때마다 열린다. 가진 배지의 효과는 모두 켜진다) */
export const FACE_PERK: Record<string, string> = { lens_archer: '주사위 +5%', rivet_soldier: '은화 +5%', circuit_hound: '정수 +5%' };
/** 렌즈 궁수: 첫 공격자 주사위의 운 (엔진 DICE_EDGE, 운 없는 상대보다 먼저 공격할 확률 50% → 55%) */
export const hasDiceLuck = (): boolean => load().faces.includes('lens_archer');
/** 리벳 병정: 판이 끝나고 받는 은화 +5% */
export const silverMul = (): number => (load().faces.includes('rivet_soldier') ? 1.05 : 1);
export const essenceMul = (): number => (load().faces.includes('circuit_hound') ? 1.05 : 1);
export function setFace(id: string): void {
  const s = load();
  if (!s.faces.includes(id)) return;
  s.face = id;
  save();
}

// ── 기록 ──
export const stats = (): Stats => load().stats;
/** 같은 판을 두 번 세지 않는다 (판 열쇠는 부르는 쪽이 정한다) */
function fresh(key: string): boolean {
  const s = load();
  if (s.seen.includes(key)) return false;
  s.seen = [key, ...s.seen].slice(0, 30);
  return true;
}
const tally = (m: Record<string, WL>, k: string, win: boolean) => {
  const r = (m[k] ??= { won: 0, lost: 0 });
  if (win) r.won++;
  else r.lost++;
};
/** 싱글플레이 한 판이 끝났다. deck: 둔 덱(세력), base: 기본 덱으로 두었나, pow: 덱의 Pow, level: 상대 실력, char: 상대 AI 캐릭터 */
export function recordSingle(key: string, g: { win: boolean; deck: string; base: boolean; pow: number; level: string; char: string }): void {
  if (!fresh(key)) return;
  const t = load().stats;
  t.single.played++;
  if (g.win) t.single.won++;
  else t.single.lost++;
  tally(t.byDeck, g.deck, g.win);
  if (g.char) tally(t.byChar, g.char, g.win);
  if (g.level === 'master') t.masterGames++;
  if (g.win) {
    if (g.base && FOUR.includes(g.deck)) t.baseWins[g.deck] = (t.baseWins[g.deck] ?? 0) + 1;
    if (g.deck === 'dark') t.darkWins++;
    if (g.pow >= POW_GOAL) t.powWins++;
  }
  save();
}
/** 멀티플레이 한 판이 끝났다. foe: 상대 이름 (모르면 빈 문자열) */
export function recordMulti(key: string, win: boolean, foe = ''): void {
  if (!fresh(key)) return;
  const t = load().stats;
  t.multi.played++;
  if (win) t.multi.won++;
  else t.multi.lost++;
  tally(t.vs, foe || '?', win);
  save();
}

// ── 등급 ──
/** 조건을 잴 때 필요한 것 가운데 이 모듈 밖에 있는 것 */
export interface RankCtx {
  tutorialDone: boolean;
}
interface Req {
  label: string;
  need: number;
  have: (t: Stats, c: RankCtx & { madeDeck: boolean; silver: number; essence: number }) => number;
}
/** 등급 칸 번호 i로 오르는 조건 (2026-12-20 만든 사람). 정하지 않은 단계(마스터 3부터)는 없다 */
const REQS: Record<number, Req[]> = {
  1: [
    { label: '튜토리얼 완료', need: 1, have: (_, c) => (c.tutorialDone ? 1 : 0) },
    { label: '싱글플레이 3승', need: 3, have: (t) => t.single.won },
  ],
  2: [
    { label: '네 세력 기본 덱으로 각 3승', need: 12, have: (t) => FOUR.reduce((a, f) => a + Math.min(3, t.baseWins[f] ?? 0), 0) },
    { label: '내 덱 만들기', need: 1, have: (_, c) => (c.madeDeck ? 1 : 0) },
  ],
  3: [{ label: '싱글플레이 50판', need: 50, have: (t) => t.single.played }],
  4: [
    { label: '멀티플레이 10승', need: 10, have: (t) => t.multi.won },
    { label: '은화 1000 사용', need: 1000, have: (_, c) => c.silver },
  ],
  5: [
    { label: '정수 500 사용', need: 500, have: (_, c) => c.essence },
    { label: `Pow ${POW_GOAL} 이상 덱으로 싱글플레이 10승`, need: 10, have: (t) => t.powWins },
  ],
  6: [{ label: '마스터 상대와 싱글플레이 50판', need: 50, have: (t) => t.masterGames }],
  7: [
    { label: '시나리오: 시즌 1 완료', need: 1, have: () => 0 },
    { label: '암흑물질로 싱글플레이 10승', need: 10, have: (t) => t.darkWins },
  ],
};
export const myRank = (): number => load().rank;
const full = (c: RankCtx) => ({ ...c, ...spentSoFar() });
/** 다음 등급과 조건마다 채운 정도. 더 오를 단계가 정해지지 않았으면 null */
export function nextRank(c: RankCtx): { index: number; reqs: { label: string; have: number; need: number }[] } | null {
  const i = load().rank + 1;
  const reqs = REQS[i];
  if (!reqs) return null;
  const t = load().stats;
  const x = full(c);
  return { index: i, reqs: reqs.map((r) => ({ label: r.label, need: r.need, have: Math.min(r.need, r.have(t, x)) })) };
}
/** 조건을 채운 만큼 오른다. 오른 등급 칸 번호들을 돌려준다 (편지는 메시지에 생긴다) */
export function checkRank(c: RankCtx): number[] {
  const up: number[] = [];
  for (let n = nextRank(c); n && n.reqs.every((r) => r.have >= r.need); n = nextRank(c)) {
    const s = load();
    s.rank = n.index;
    s.rankDay[n.index] = mmdd();
    up.push(n.index);
    save();
  }
  return up;
}

// ── 메시지 (메일함) ──
export interface Mail {
  id: string;
  date: string;
  title: string;
  body: string;
  prize?: Prize & { face?: string };
  quest?: Quest;
  /** 중요한 공지: 메시지에서 배지를 진한 바탕으로 (2026-12-20 만든 사람) */
  important?: boolean;
}
/** 퀘스트 (2026-12-20 만든 사람: 메시지로 와서 수락하거나 거절한다. 수락하면 첫 화면에 쪽지로 붙고, 취소할 수 있다).
 *  센다: 수락한 뒤로 늘어난 값. 내용과 보상은 가안 */
export type QuestMetric = 'singlePlay' | 'singleWin' | 'multiPlay' | 'multiWin' | 'silverSpent' | 'essenceSpent' | 'seasonDeck';
export interface Quest {
  id: string;
  /** 의뢰한 NPC (캐릭터 id. 2026-12-20 만든 사람: 퀘스트는 NPC가 의뢰한다, 그 배지가 뜬다) */
  npc: string;
  title: string;
  metric: QuestMetric;
  need: number;
  prize: Prize;
  /** 편지에 함께 적는 안내 (NPC의 말, 해요체) */
  guide?: string;
  /** 처음부터 와 있지 않고 때가 되면 부친다 (sendQuest). 예: 시나리오 1-1을 깬 뒤 */
  later?: boolean;
}
export const QUESTS: Quest[] = [
  { id: 'q-single-1', npc: 'bella', title: '싱글플레이 1승', metric: 'singleWin', need: 1, prize: { silver: 50 } },
  { id: 'q-multi-1', npc: 'pip', title: '멀티플레이 한 판', metric: 'multiPlay', need: 1, prize: { essence: 10 } },
  // 2027-01-01 만든 사람: '시나리오의 1-1이나 1-2 깨고 나면 메시지가 와서 덱 편집에 대해 알려 주도록 해. 가르친 뒤 배워서 수행하면 보상도 주고.'
  { id: 'q-deck-1', npc: 'iris', title: '새 카드를 넣은 내 덱 저장', metric: 'seasonDeck', need: 1, prize: { silver: 100 }, later: true, guide: '받은 카드는 덱에 넣어야 쓸 수 있어요. 첫 화면의 출전 덱을 눌러 덱 보관함을 열고 「새 덱」을 누르면 덱 틀이 열려요. 틀의 카드를 눌러 빼고, 아래 선반의 새 카드를 눌러 넣은 뒤 저장하세요.' },
];
/** 퀘스트 편지 (새 소식과 함께 메시지에 온다) */
const QUEST_MAIL: Mail[] = QUESTS.filter((q) => !q.later).map((q) => ({ id: `mq-${q.id}`, date: '12-20', title: `퀘스트 · ${q.title}`, body: `보상 ${prizeWords(q.prize)}`, quest: q }));
function prizeWords(p: Prize): string {
  return [p.silver ? `은화 ${p.silver}` : '', p.essence ? `정수 ${p.essence}` : '', p.card ? faceName(p.card) : '', ...(p.cards ?? []).map(([id, n]) => `${faceName(id)}${n > 1 ? ` ${n}장` : ''}`)].filter(Boolean).join(' · ');
}
/** 새 소식 (새것을 위에) */
export const NEWS: Mail[] = [
  { id: 'n1220-home', date: '12-20', title: '첫 화면이 바뀌었습니다', body: '내 정보와 등급, 출전 덱, 세 가지 게임 방식을 첫 화면에서 봅니다.' },
  { id: 'n1219-fix', date: '12-19', title: '멀티플레이 멈춤을 고쳤습니다', body: '연출 중 오류가 나도 판이 이어집니다.' },
  { id: 'n1219-deck', date: '12-19', title: '내 덱과 재화', body: '은화로 카드를 사고, 정수로 뽑아 내 덱을 짭니다.' },
];
const faceName = (id: string): string => {
  try {
    return getDef(id).name;
  } catch {
    return id;
  }
};
/** 단계는 로마 숫자로 (2026-12-20 만든 사람): 비기너 I · II · III */
const ROMAN3 = ['I', 'II', 'III'];
export const rankName = (i: number): string => `${rankOf(i).name} ${ROMAN3[rankOf(i).step - 1]}`;
/** 받은 편지 (새것을 위에): 등급 편지와 새 소식 */
export function mails(): Mail[] {
  const s = load();
  const ranks: Mail[] = [];
  for (let i = s.rank; i >= 1; i--) {
    const face = RANK_FACE[i];
    // 받을 배지는 보상 줄(배지 그림과 '배지')로 보인다
    ranks.push({ id: rankMailId(i), date: s.rankDay[i] ?? '', title: `${rankName(i)}에 올랐습니다`, body: '', ...(face ? { prize: { face } } : {}) });
  }
  // 날짜는 '월-일'뿐이라 해가 바뀌면 1월의 새 편지가 12월 편지 아래로 갔다 (2027-01-01): 오늘보다 뒤의 날짜는 지난해로 본다
  const today = mmdd();
  const key = (d: string): string => (d > today ? '0' : '1') + d;
  return [...s.inbox, ...ranks, ...QUEST_MAIL, ...NEWS].sort((a, b) => (key(b.date) > key(a.date) ? 1 : key(b.date) < key(a.date) ? -1 : 0));
}
/** 편지를 부친다 (같은 id는 한 번만). 부쳤으면 true */
export function post(m: Omit<Mail, 'date'>): boolean {
  const s = load();
  if (s.inbox.some((x) => x.id === m.id)) return false;
  s.inbox.unshift({ ...m, date: mmdd() });
  save();
  return true;
}
/** 때가 되어 오는 퀘스트 편지를 부친다 (같은 퀘스트는 한 번만) */
export function sendQuest(id: string): boolean {
  const q = QUESTS.find((x) => x.id === id);
  return q ? post({ id: `mq-${q.id}`, title: `퀘스트 · ${q.title}`, body: '', quest: q }) : false;
}
export const isRead = (id: string): boolean => load().read.includes(id);
export const isGot = (id: string): boolean => load().got.includes(id);
/** 메시지 단추의 수: 읽지 않았거나, 받지 않은 선물이 있거나, 수락·거절을 정하지 않은 퀘스트 편지 */
export const mailBadge = (): number => mails().filter((m) => !isRead(m.id) || (m.prize && !isGot(m.id)) || (m.quest && questState(m.quest.id) === 'new')).length;
/** 메시지를 열었다: 모두 읽음 */
export function readAll(): void {
  const s = load();
  for (const m of mails()) if (!s.read.includes(m.id)) s.read.push(m.id);
  save();
}
/** 편지의 선물을 받는다. 받은 것을 돌려준다 */
export function claim(id: string): Mail['prize'] | null {
  const m = mails().find((x) => x.id === id);
  const s = load();
  if (!m?.prize || s.got.includes(id)) return null;
  const { face, ...rest } = m.prize;
  if (face && !s.faces.includes(face)) s.faces.push(face);
  if (rest.card || rest.cards?.length || rest.silver || rest.essence) give(rest);
  s.got.push(id);
  save();
  return m.prize;
}

// ── 퀘스트 ──
/** 한꺼번에 받을 수 있는 퀘스트 (2026-12-20 만든 사람: 최대 2개) */
const MAX_QUESTS = 2;
function metric(m: QuestMetric): number {
  const t = load().stats;
  const sp = spentSoFar();
  return { singlePlay: t.single.played, singleWin: t.single.won, multiPlay: t.multi.played, multiWin: t.multi.won, silverSpent: sp.silver, essenceSpent: sp.essence, seasonDeck: sp.seasonSaves }[m];
}
const questById = (id: string): Quest | undefined => QUESTS.find((q) => q.id === id);
/** new = 아직 정하지 않음, active = 수락함, declined = 거절함, cancelled = 수락했다가 취소함, finished = 보상까지 받음.
 *  거절하거나 취소한 퀘스트는 다시 받을 수 없다 (2026-12-20 만든 사람) */
export function questState(id: string): 'new' | 'active' | 'declined' | 'cancelled' | 'finished' {
  const s = load();
  if (s.finished.includes(id)) return 'finished';
  if (s.quests.some((q) => q.id === id)) return 'active';
  if (s.cancelled.includes(id)) return 'cancelled';
  if (s.declined.includes(id)) return 'declined';
  return 'new';
}
/** 수락한 퀘스트와 채운 정도 */
export function activeQuests(): { quest: Quest; have: number }[] {
  return load()
    .quests.map((a) => ({ a, q: questById(a.id) }))
    .filter((x): x is { a: { id: string; base: number }; q: Quest } => !!x.q)
    .map(({ a, q }) => ({ quest: q, have: Math.min(q.need, Math.max(0, metric(q.metric) - a.base)) }));
}
/** 수락한다. 못 하면 까닭 */
export function acceptQuest(id: string): string | null {
  const q = questById(id);
  const s = load();
  if (!q || questState(id) !== 'new') return '받을 수 없는 퀘스트입니다.';
  if (s.quests.length >= MAX_QUESTS) return `퀘스트는 ${MAX_QUESTS}개까지 받을 수 있습니다.`;
  s.quests.push({ id, base: metric(q.metric) });
  save();
  return null;
}
export function declineQuest(id: string): void {
  const s = load();
  if (questState(id) !== 'new') return;
  s.declined.push(id);
  save();
}
/** 수락한 퀘스트를 취소한다. 다시 수행할 수 없다 (2026-12-20 만든 사람. 전에는 메시지에서 다시 수락할 수 있었다) */
export function cancelQuest(id: string): void {
  const s = load();
  if (!s.quests.some((q) => q.id === id)) return;
  s.quests = s.quests.filter((q) => q.id !== id);
  s.cancelled.push(id);
  save();
}
/** 다 채운 퀘스트의 보상을 받는다 */
export function finishQuest(id: string): Prize | null {
  const x = activeQuests().find((a) => a.quest.id === id);
  if (!x || x.have < x.quest.need) return null;
  const s = load();
  s.quests = s.quests.filter((q) => q.id !== id);
  s.finished.push(id);
  give(x.quest.prize);
  save();
  return x.quest.prize;
}
