// 시험판 화면 (가로형 · TRPG 탁자). 규칙은 전부 engine에 있고, 여기서는 보여주고 입력만 받는다.
// 탁자는 960×540 고정 크기로 그리고 화면에 맞춰 통째로 키우거나 줄인다.
import AiWorker from './ai-worker?worker&inline';
import './fonts.css';
import './style.css';
import TITLE_SVG from './title.svg?raw';
import EMBLEMS_SVG from './emblems.svg?raw';
import { emblemSvg } from './emblem';
/** 장식 띠: 네 재료(강철 리벳·유리 조각·실리콘 칩·플라스틱 부품)의 최소 단위 */
const ORN = `<div class="orn" aria-hidden="true">${EMBLEMS_SVG}</div>`;
import { artClass, injectArtStyles, skin } from './art';
import { deckObjHtml } from './deckobj';
import { SHOP_TABS, shopFoot, shopHtml, shopItem } from './shop';
import { MAP_AT, mapLive, mapSvg, sceneFx } from './scmap';
import { trayBlock, trayCapture, trayCoverFlash, trayFlip, trayHtml, trayShake, type TrayNote } from './decktray';
import { badges, fitNames, nameStrip } from './cardface';
import { setSound, sfx, soundOn, unlockSound } from './sound';
import { drawGo, syncDraw } from './drawfx';
import { HEART_OUT, finaleLand, finalePlay, finaleStop } from './finale';
import { introOn, introPlay, introStop, introWanted, type Landing } from './intro';
import { purse, rewardAfter, rewardFlush, rewardGain, rewardMail, rewardPrize, rewardRank, rewardSlip, rewardSource, rewardSpend, type Gift, type Source } from './reward';
import { shiftAfter, shiftEnter, shiftPanel, shiftPress, shiftRelease, shiftResult, shiftScene, shiftWindow, shiftWipe } from './shift';
import { motionAfter, motionBefore, motionDraw, motionDeal, motionPlaced, motionReset, motionShuffle } from './motion';
import { EMOTES, REPLY, heroOf, type Hero, type LineKey } from './heroes';
import { CHARACTER_HEROES } from './character-lines';
import { chooseAt } from '../engine/brain';
import { characterById, charactersOf } from '../engine/characters';
import { setStageFaction, setStageHeroes, setStageMe, stageClose, stageEvent, stageIsOpen, stageKeeps, stageReset, stageSpeed } from './stage';
import { Net } from './net';
import { activeDeck, activeList, allMyDecks, decksFull, DRAW_COST, randomDeck, randomList, setRandomDeck, buy, clearedStages, clearStage, coverOf, DECK_NAME_MAX, deckIssues, extraOf, findDeck, gamePrize, isNewCard, markRewarded, markSeen, MAX_MY_DECKS, myDecks, newDeck, nextStage, owned, removeDeck, renameDeck, rewarded, saveDeck, seasonDone, setActive, wallet, type MyDeck, type Prize } from './collection';
import { LESSONS, TIPS, TUT_FOE, TUT_GUIDE, TUT_PLAYER, type TutCtx } from './tutorial';
// 첫 화면 오른쪽 물건 (2026-12-20 만든 사람이 준 만화풍 그림, scripts/props-cut.py로 잘라 낸 투명 아이콘)
import PROP_BOOK from '../assets/props/book.webp?url';
import PROP_INK from '../assets/props/ink.webp?url';
import PROP_POUCH from '../assets/props/pouch.webp?url';
import PROP_ORE from '../assets/props/ore.webp?url';
import { acceptQuest, activeQuests, cancelQuest, checkRank, claim, declineQuest, finishQuest, isGot, isRead, mailBadge, post, sendQuest, questState, mails, FACE_PERK, hasDiceLuck, myFace, myFaces, myName, silverMul, essenceMul, myRank, nextRank, rankName, rankOf, readAll, recordMulti, recordSingle, setFace, setName, stats, type Tier, type WL } from './profile';
import type { ServerMsg, StepMsg } from '../server/room';
import {
  ALL_DECKS,
  DECKS,
  BOTH_ITEMS,
  DWARF_FROM,
  ENEMY_ITEMS,
  RULES,
  applyAction,
  cardCost,
  handCost,
  genBonus,
  genName,
  genStepText,
  checkAction,
  chooseAction,
  createGame,
  DICE_EDGE,
  eventFor,
  getDeck,
  getDef,
  getView,
  other,
  siteNeedFor,
  type Action,
  type AiLevel,
  type CardDef,
  type CardList,
  DECK_POINT_CAP,
  DECK_SIZE,
  RARITY_LIMIT,
  listPoints,
  type GameEvent,
  type GameState,
  type GameView,
  type Side,
  type SiteDef,
  type HaloStat,
  type AbilityFx,
  type StarDeath,
  type StepResult,
  type UnitDef,
  type UnitRef,
  deckPool,
  lendable,
  scenarioOf,
  stageList,
  type Scenario,
  type Stage,
} from '../engine';
import { BURST, HALO_LAST, burstParts } from '../engine/cards';

// 나와 상대의 자리. 혼자 하기(AI)에서는 늘 0과 1, 친구 대전에서는 서버가 정해 준 자리 (2026-12-04)
let ME: Side = 0;
let AI: Side = 1;
const BASE_W = 960;
const BASE_H = 540;
const $app = document.getElementById('app')!;

/** slot = 내 칸, enemy = 상대 칸 (상대 유닛에 바르는 착색) */
type Target = { slot?: number; enemy?: number; land?: number; tactic?: number };
type Inspect =
  | { kind: 'hand'; uid: number }
  | { kind: 'slot'; side: Side; slot: number }
  | { kind: 'land'; i: number }
  | { kind: 'tactic'; side: Side; i: number }
  | { kind: 'card'; id: string; back?: Exclude<Inspect, null> }
  | null;
type Overlay = null | 'rules' | 'log' | 'over' | 'dice' | 'shuffle' | 'discard' | 'menu' | 'code' | 'play' | 'deck' | 'tut' | 'draw' | 'mail' | 'face' | 'name' | 'shop' | 'sczoom';

const ui = {
  /** 튜토리얼 중이면 레슨 번호·단계 (2026-12-18). 졸업 판의 한 줄 도움말은 tip */
  tut: null as null | { li: number; step: number; t0: number; tips: string[]; tip: string | null },
  /** 시나리오 (2027-01-01): 지금 두는 단계 (first = 이번 판에 처음 깼다) */
  sc: null as null | { season: number; n: number; first?: boolean },
  /** 단계의 장면: 열어 본 단계, 크게 보는 카드, 고른 빌린 카드 (null = 아직 안 골랐다 → 첫 카드, '' = 빌리지 않는다), 대사를 이미 다 보인 단계 */
  scView: 1,
  scZoom: null as string | null,
  scLend: null as string | null,
  /** 이 단계에 들고 갈 세력. 장면에 들어설 때 정한다: 출전 덱이 무작위면 그때 뽑는다 (2027-01-02) */
  scDeck: '',
  /** 장면에서 몇째 말까지 넘겼는지, 마지막으로 찍은 말 ('단계:줄') */
  scLine: 0,
  scTold: '',
  /** 장면이 단계가 아니라 맺는 장면을 보이고 있다 (마지막 단계를 깬 뒤) */
  scEnd: false,
  /** 지도의 움직임: 들어설 때 한 번만 길이 그어진다 ('' = 아직 그리지 않음, 'drawn'), 마지막 단계를 처음 깨고 돌아온 길이면 별이 다시 뜬다 */
  mapFx: '' as '' | 'drawn',
  mapRise: false,
  /** 시나리오 화면의 시안 (견주는 동안만): a = 밤의 지도와 대사 상자, b = 종이 성도와 책장 */
  /** select = 첫 화면 (2026-12-20부터. 예전엔 덱 고르기), decks = 출전 덱 고르기 */
  screen: 'select' as 'select' | 'decks' | 'game' | 'pvp' | 'map' | 'scene' | 'shop',
  /** 재료 상점: 보고 있는 칸(세력이나 중립)과 크게 보는 카드 */
  shopTab: '',
  shopPick: null as string | null,
  /** 메시지를 열 때 읽지 않았던 편지 (붉은 점), 막 받은 선물 안내 */
  mailNew: [] as string[],
  mailMsg: '',
  /** 지금 싱글플레이 판의 열쇠 (기록을 한 번만 세게) */
  gameKey: '',
  /** 혼자 하기(AI 상대) 또는 친구 대전 */
  mode: 'ai' as 'ai' | 'pvp',
  myDeck: 'glass',
  /** 덱 고르기에서 고른 것 ('random'이면 판을 열 때마다 덱을 뽑는다. myDeck은 실제로 두는 덱) */
  pick: 'glass',
  aiDeck: 'random',
  /** 지금 판의 상대 캐릭터 (2026-12-05 만든 사람: 덱은 고르고 캐릭터는 그 덱의 캐릭터 가운데 무작위) */
  aiChar: 'iris',
  /** 상대 실력 (2026-12-03): 입문 · 기본 · 마스터 (2026-12-05부터 새 엔진 engine/brain.ts의 DEPTH) */
  aiLevel: 'basic' as AiLevel,
  state: null as GameState | null,
  view: null as GameView | null,
  prevView: null as GameView | null,
  selected: null as number | null,
  /** 성간 이동: 먼저 고른 내 유닛의 칸 (다음에 옮길 땅을 고른다) */
  moveFrom: null as number | null,
  inspect: null as Inspect,
  busy: false,
  speed: 1,
  scale: 1,
  hl: {} as { terrain?: number; refs?: UnitRef[] },
  status: '',
  err: '',
  log: [] as string[],
  overlay: null as Overlay,
  /** 덱 보기 창 (2026-12-15): 보는 덱과, 눌러서 크게 본 카드 */
  deckView: '',
  deckZoom: null as string | null,
  /** 덱 보관함의 무작위: 덱을 고르는 상자가 펼쳐진 세력 (없으면 '') */
  rndOpen: '',
  /** 덱 창에서 보는 목록: '' = 기본 덱, 그 밖은 내 덱 id (2026-12-19) */
  deckList: '',
  /** 내 덱을 고치는 중이면 카드마다 장 수 (저장 전) */
  deckEdit: null as Record<string, number> | null,
  /** 고치는 내 덱의 이름 (저장할 때 바뀐다. 2026-12-20 만든 사람: 내 덱 이름을 바꿀 수 있어야) */
  deckName: '',
  /** 덱 틀 (2027-01-01): 가운데 한 줄에 적을 것, 이름을 고치는 중인가, 방금 만든 덱(취소하면 지운다) */
  trayNote: null as TrayNote | null,
  trayRename: false,
  /** 덱의 표지로 고른 카드 ('' = 고르지 않았다: 가장 비싼 카드), 표지를 고르는 중인가 */
  trayCover: '',
  trayPick: false,
  deckFresh: '',
  /** 새 덱을 만들기 전에 보던 덱 (취소하면 그리로 돌아간다) */
  deckBackTo: '',
  /** '지우기'를 한 번 눌렀다 (한 번 더 누르면 지운다) */
  /** 막 받은 보상과, 확인을 누르면 돌아갈 창 */
  /** 방금 끝난 AI 판의 보상 (2026-12-19) */
  prize: null as null | { silver: number; essence: number; firstWin: boolean; firstPlay: boolean },
  /** 묻는 창 (2026-12-20 만든 사람: 휴대폰 기본 확인 상자만 혼자 달라 게임 창으로 통일). '예'를 누르면 run */
  ask: null as null | { msg: string; run: () => void; yes: string; no: string },
  /** 뽑기 창에서 방금 뽑은 카드 (장 수 제한이 차서 은화로 바뀌었으면 silver) */
  /** 덱 고치기에서 '은화 n'을 한 번 누른 카드 (한 번 더 누르면 산다) */
  buyArm: '',
  /** Battle 창: 들어갈 코드, 만들 방의 코드, 안내 */
  code: '',
  hostCode: '',
  codeMsg: '',
  dice: null as null | { rolls: [number, number][]; attacker: Side; rolling: boolean; idx: number; done: () => void },
  discardSide: ME as Side,
  rotateOk: false,
  /** 탁자 크기: 세로 540은 그대로, 가로는 화면 비율에 맞춰 960~1280으로 늘어난다 */
  tw: BASE_W,
  th: BASE_H,
  /** 왼쪽·오른쪽 기둥(장부·전술 칸) 폭과 가운데 지도 폭 */
  rw: 164,
  mw: 600,
  /** 손 안 띠 너비 */
  hw: 800,
  /** 감정 표현 메뉴가 열린 쪽 */
  emote: null as Side | null,
  /** 자리마다 캐릭터 id (2026-12-14 만든 사람: 내 캐릭터도 고를 필요 없이 무작위. 친구 대전은 서버가 정해 보낸다) */
  chars: ['', ''] as [string, string],
  /** 상대 대사 끄기 (하스스톤의 '침묵') */
  oppMuted: false,
  lastTalk: [0, 0] as [number, number],
  said: new Set<string>(),
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
/** 땅(열) 번호들: 규칙의 칸 수를 따른다 */
const LANES = Array.from({ length: RULES.slots }, (_, i) => i);
const KIND_LABEL = { unit: '유닛', item: '강화', spell: '전술', terrain: '지형', site: '건축' } as const;
const RARITY = { C: '커먼', UC: '언커먼', R: '레어', U: '유니크', E: '이벤트' } as const;
const HEART =
  '<svg viewBox="0 0 100 90" aria-hidden="true"><path d="M50 86 C20 64 4 46 4 26 C4 12 15 3 28 3 C38 3 46 9 50 17 C54 9 62 3 72 3 C85 3 96 12 96 26 C96 46 80 64 50 86Z"/></svg>';
const GEM =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 L88 36 L50 96 L12 36 Z"/><path d="M12 36 H88 M50 4 L34 36 L50 96 L66 36 Z" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="3"/></svg>';
const DUMP =
  '<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M1 19 L7 8 L11 12 L16 4 L23 19 Z"/></svg>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const nameOf = (id: string | null) => (id ? getDef(id).name : '뒷면 카드');
const who = (side: Side) => (side === ME ? '나' : '상대');
const deckName = (id: string) => (id === 'random' ? '무작위' : (ALL_DECKS.find((d) => d.id === id)?.name ?? id));
setStageFaction(deckName);
/** 받을 것을 한 줄로: '신기루, 정수 30' */
// 보상은 재화(은화 · 정수)를 먼저, 카드 · 배지를 뒤에 (2026-12-20 만든 사람)
/** 받을 카드의 이름들 (여러 장이면 '별 풍선 2장') */
const cardWords = (p: Prize, q = (t: string) => t): string[] => [...(p.card ? [q(nameOf(p.card))] : []), ...(p.cards ?? []).map(([id, n]) => `${q(nameOf(id))}${n > 1 ? ` ${n}장` : ''}`)];
const prizeText = (p: Prize): string => [p.silver ? `은화 ${p.silver}` : '', p.essence ? `정수 ${p.essence}` : '', ...cardWords(p), p.face ? '배지' : ''].filter(Boolean).join(', ');
/** 메시지에서 받은 선물 한 줄 */
const prizeLine = (p: Prize & { face?: string }): string =>
  `받았습니다: ${[p.silver ? `은화 ${p.silver}` : '', p.essence ? `정수 ${p.essence}` : '', ...cardWords(p, (t) => `「${t}」`), p.face ? `배지 「${getDef(p.face).name}」` : ''].filter(Boolean).join(', ')}.`;
/** 은화·정수 딱지 */
const coin = (kind: 'silver' | 'ess', text: string) => `<span class="money ${kind}"><i aria-hidden="true"></i>${text}</span>`;
/** 지갑: 가진 은화와 정수. 날아오는 중인 몫은 닿을 때 오른다 (client/reward.ts) */
const purseHtml = (cls = ''): string => {
  const w = wallet();
  return `<div class="wallet${cls}" aria-label="은화 ${w.silver}, 정수 ${w.essence}">${coin('silver', `<b data-purse="silver">${purse('silver')}</b>`)}${coin('ess', `<b data-purse="essence">${purse('essence')}</b>`)}</div>`;
};
/** 받은 카드와 배지는 가운데에 크게 보여 준다 */
const giftsOf = (p: Prize): Gift[] => [...(p.card ? [{ kind: 'card' as const, html: cardFace(p.card) }] : []), ...(p.cards ?? []).map(([id, n]) => ({ kind: 'card' as const, html: `${cardFace(id)}${n > 1 ? `<b class="rw-n">×${n}</b>` : ''}` })), ...(p.face ? [{ kind: 'face' as const, html: `<span class="rw-badge${artClass(p.face)}"></span>` }] : [])];
const gain = (p: Prize, from: Source, wait = 0) => rewardGain(p, from, giftsOf(p), wait);
/** 첫 공격자 주사위의 운: 나(0번 자리)만. AI는 배지가 없다 (렌즈 궁수 배지, 2026-12-20) */
const myDiceEdge = (): [number, number] => [hasDiceLuck() ? DICE_EDGE : 0, 0];
/** 보상을 아이콘으로 (2026-12-20 만든 사람: '정수'라고 쓰니 직관적이지 않다): 카드는 작은 카드 그림과 이름, 은화·정수는 지갑과 같은 아이콘과 수 */
const prizeHtml = (p: Prize): string =>
  `<span class="pz" aria-label="${esc(prizeText(p))}">${p.silver ? coin('silver', String(p.silver)) : ''}${p.essence ? coin('ess', String(p.essence)) : ''}${p.card ? `<span class="pz-c"><i class="pz-card${artClass(p.card)}" aria-hidden="true"></i>${esc(nameOf(p.card))}</span>` : ''}${(p.cards ?? []).map(([id, n]) => `<span class="pz-c"><i class="pz-card${artClass(id)}" aria-hidden="true"></i>${esc(nameOf(id))}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}${p.face ? `<span class="pz-c"><i class="pz-face${artClass(p.face)}" aria-hidden="true"></i>배지</span>` : ''}</span>`;
/** 덱 이름과 쓰는 내 덱 이름 (2026-12-19): '유리 · 내 덱 1' */
const myDeckLabel = (id: string) => `${deckName(id)}${sortieDeck(id) ? ` · ${sortieDeck(id)!.name}` : ''}`;
/** 그 세력으로 둘 때 쓰는 내 덱 (기본 덱이면 undefined). 출전 덱이 무작위면 덱 보관함의 무작위에서 세력마다 골라 둔 덱, 아니면 그 세력의 출전 덱 */
const sortieDeck = (base: string): MyDeck | undefined => (ui.pick === 'random' ? randomDeck(base) : activeDeck(base));
const sortieList = (base: string): CardList | null => (ui.pick === 'random' ? randomList(base) : activeList(base));
/** 대전 서버에 보낼 내 덱 목록 (기본 덱이면 없음) */
const listMsg = () => {
  const list = sortieList(ui.myDeck);
  return list ? { list } : {};
};
/** 숨은 덱 암흑물질이 상대의 '무작위'에 나오나 (2026-12-31 만든 사람: 시즌 1의 시나리오를 깨야만 나오게 한다. 사일로가 마지막 상대라서) */
const darkOpen = (): boolean => seasonDone(1);
// ── 시나리오 (2027-01-01, docs/season-1.md): 제 덱으로 단계를 차례로 깬다. 상대는 새 카드를 넣은 컨셉 덱 ──
const SEASON = 1;
const scNow = (): Scenario => scenarioOf(SEASON)!;
const stageOf = (n: number): Stage | undefined => scNow().stages.find((x) => x.n === n);
const stageNo = (n: number): string => `${SEASON}-${n}`;
/** 지금 두는 판이 시나리오의 단계면 그 단계 */
const inStage = (): Stage | null => (ui.sc && ui.mode === 'ai' && !ui.tut ? (stageOf(ui.sc.n) ?? null) : null);
const stagePrize = (st: Stage): Prize => ({
  ...(st.reward.cards ? { cards: Object.entries(st.reward.cards) } : {}),
  ...(st.reward.silver ? { silver: st.reward.silver } : {}),
  ...(st.reward.essence ? { essence: st.reward.essence } : {}),
});
/** 이 단계에 들고 갈 세력. 장면에 들어설 때 정해 둔다: 출전 덱이 무작위면 그때 네 세력 가운데 하나를 뽑는다
 *  (2027-01-02 만든 사람: '그렇게 해.' 전에는 Play를 누를 때 뽑아서, 장면에서는 세력을 몰라 중립 카드만 빌릴 수 있었다).
 *  '다시 도전'은 같은 세력으로 간다. 장면을 거치지 않았으면(이어 하던 판의 다시 도전) 지금 판의 세력 */
const stageDeck = (): string => ui.scDeck || (ui.pick === 'random' ? (DECKS.some((d) => d.id === ui.myDeck) ? ui.myDeck : rollMyDeck()) : ui.pick);
/** 빌릴 수 있는 카드: 깬 단계의 레어 가운데 들고 갈 세력과 중립 (덱 짜기 규칙과 같다) */
const lendOptions = (): string[] => lendable(scNow(), clearedStages(SEASON), stageDeck());
/** 고른 빌린 카드 (아직 안 골랐으면 첫 카드, 일부러 뺐으면 없음) */
const lendPick = (): string | null => {
  const opts = lendOptions();
  if (ui.scLend === '') return null;
  return ui.scLend && opts.includes(ui.scLend) ? ui.scLend : (opts[0] ?? null);
};
/** 단계를 처음 깼다: 보상과 알림이 메시지함으로 간다 */
function stageFirstClear(st: Stage): void {
  post({ id: `sc${SEASON}-${st.n}`, title: `시나리오 보상 · ${stageNo(st.n)} ${st.title}`, body: '', prize: stagePrize(st) });
  if (st.lend?.length) post({ id: `sc${SEASON}-${st.n}-lend`, title: `빌린 카드 · ${st.lend.map((id) => nameOf(id)).join(', ')}`, body: '시나리오의 단계를 시작할 때 한 장을 골라 손에 쥐고 시작합니다. 덱을 섞어도 손에 남고, 쓰면 사라집니다.' });
  // 첫 단계를 깨면 이리스가 덱 고치는 법을 알려 주고 의뢰한다 (해 보면 보상)
  if (st.n === 1) sendQuest('q-deck-1');
  if (st.reward.unlock) post({ id: `sc${SEASON}-open`, title: `시즌 ${SEASON}의 카드가 열렸습니다`, body: `재료 상점과 연금술 가속기에서 시즌 ${SEASON}의 카드를 얻습니다. 상대 덱 무작위에 암흑물질이 나옵니다.`, important: true });
}
const rollFrom = (decks: readonly { id: string }[]): string => decks[Math.floor(Math.random() * decks.length)].id;
/** 상대의 무작위 덱 (2026-12-05 만든 사람: 숨은 덱 암흑물질은 '무작위'를 골라야만 나온다. 나올 수 있는 덱이 같은 확률) */
const rollAiDeck = (): string => rollFrom(darkOpen() ? ALL_DECKS : DECKS);
/** 판을 열 때 내가 둘 덱. 내 무작위에는 암흑물질이 없다 (2026-12-31 만든 사람: 암흑물질과 사일로는 상대로만. 전에는 다섯 덱 가운데 하나였다) */
const rollMyDeck = (): string => (ui.pick === 'random' ? rollFrom(DECKS) : ui.pick);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const canAct = () => !!ui.state && !ui.busy && ui.state.phase === 'prep' && ui.state.preparing === ME;
const costOf = (d: CardDef) => (ui.state ? cardCost(ui.state, ME, d) : d.cost);

// ── 카드 설명 ──
/** 종류 줄 (2026-12-16 만든 사람: 순서에 편집 질서를). 재질 → 생김새 → 카드 종류, 큰 갈래부터 좁혀 가다 '무엇인지'로 끝난다.
 *  문화재 이름(청자 상감운학문 매병 = 재질 · 기법 · 무늬 · 그릇 모양)과 같은 우리말 순서라 '유리 인간 유닛'처럼 한 덩이로 읽힌다.
 *  층은 띄어쓰기로, 같은 층의 둘은 붙은 가운뎃점으로 ('유리 괴수·비행 유닛'). 덧붙는 정보(지금 비용, 이 덱에 n장)만 ' · ' 뒤에.
 *  세부 종류가 카드 종류나 카드 이름과 같으면 빼고(강화유리 '강화', 착색 '착색'), 중립은 재질을 쓰지 않는다 */
/** 강화 카드 가운데 제 종류 이름으로 부르는 갈래: 규칙이 가리키는 것만 (2026-12-16: '실리콘 한 턴 강화 강화'처럼 꾸밈말 세부 종류가 겹쳐 보였다).
 *  장비 = 용광로가 가리킨다('손의 장비'). 만든 사람(2026-12-16): '장비 강화'는 '장비를 강화한다'로 읽히니 '강철 장비'처럼 더 좁은 종류 이름으로 줄을 끝낸다 */
const ITEM_TYPES = new Set(['장비']);
function kindLine(d: CardDef): string {
  const narrow = d.kind === 'item' && ITEM_TYPES.has(d.sub) ? d.sub : '';
  const label = narrow || KIND_LABEL[d.kind];
  const sub = d.kind === 'unit' ? d.form : '';
  return [d.faction !== '중립' ? d.faction : '', sub !== label && sub !== d.name ? sub : '', label].filter(Boolean).join(' ');
}

/** 초신성 폭발 (2026-12-17): 카드에 박힌 별의 공격·방어 */
function burstLine(d: CardDef): string {
  if (!d.id.startsWith(BURST)) return '';
  const { dmg, gift } = burstParts(d.id);
  return `<div class="istat"><span>공격<b>${dmg}</b></span><span>방어<b>${gift}</b></span></div>`;
}
function statsLine(d: UnitDef): string {
  return `<div class="istat"><span>공격<b>${d.atk}</b></span><span>방어<b>${d.def}</b></span><span>체력<b>${d.hp}</b></span>${d.shatter ? `<span class="kw">깨짐<b>${d.shatter}</b></span>` : ''}</div>`;
}

/** 살펴보기 판: 왼쪽 장부 자리에 큰 카드와 설명을 펼친다 */
/** 도감 쪽 번호: 세력마다 묶음(유리 40번대, 강철 100번대…)을 두고 덱 안 순서를 더한다 */
const PAGE_BASE: Record<string, number> = { 중립: 1, 유리: 41, 강철: 101, 실리콘: 201, 플라스틱: 301, 암흑물질: 401 };
function pageNo(id: string): number {
  const d = getDef(id);
  for (const dk of ALL_DECKS) {
    const i = dk.cards.findIndex(([cid]) => cid === id);
    if (i >= 0) return (PAGE_BASE[d.faction] ?? 1) + i;
  }
  return PAGE_BASE[d.faction] ?? 1;
}

/** 바뀌어 될 카드·생기는 카드 (2026-12-15 만든 사람: 마천루 골조 같은 카드는 상세 아래에 작게 '마천루'까지.
 *  2026-12-16 만든 사람: 폴리머 키메라가 갈라져 생기는 키메라, 신기루가 일으키는 신기루도.
 *  2026-12-17 만든 사람: 헤일로가 남기는 백색왜성도 — 손·덱의 암흑 헤일로, 판에서는 지금 쓰러지면 남기는 주계열성·거성). 덱에 없는 카드만 */
// 2026-12-17 만든 사람: 다 자란 헤일로는 초신성으로 터져 중성자별과 초신성 폭발 전술을 남긴다 → 둘 다 (덱·손의 암흑 헤일로는 백색왜성까지)
const BECOMES: Record<string, string[]> = {
  skyscraper_frame: ['skyscraper'],
  polymer_chimera: ['chimera_spawn'],
  mirage: ['mirage_image'],
  dm_halo: ['dm_burst', 'dm_neutron', 'dm_dwarf'],
  dm_mainseq: ['dm_dwarf'],
  dm_giant: ['dm_dwarf'],
  dm_supergiant: ['dm_burst', 'dm_neutron'],
  dm_collapse: ['dm_burst', 'dm_hole'],
  dm_sgra: ['dm_hole'],
};
function teaseHtml(d: CardDef): string {
  return (BECOMES[d.id] ?? [])
    .map((to) => {
      const t = getDef(to);
      // 유닛이면 수치를 (신기루의 0/0/0, 키메라의 3/1/3)
      const st = t.kind === 'unit' && t.id !== 'dm_hole' ? `<span class="tst">${t.atk}/${t.def}/${t.hp}</span>` : '';
      return `<div class="itease"><span class="tth f-${t.faction}${artClass(t.id)}"></span><span class="ttx"><b>→ ${esc(t.name)}${st}</b>${esc(t.text)}</span></div>`;
    })
    .join('');
}

/** 등급 딱지 (2026-12-15 만든 사람: 등급이 더 티 나게, 영어로. 2026-12-16: 능력 딱지 옆이 아니라 종류 줄 맨 앞에). 순은 Common · 청자 Uncommon · 밝힌 자수정 Rare · 황금 Unique (2026-12-16 만든 사람). 예비 색 오팔(.irar.r-opal)은 스페셜·이벤트 카드용 */
const RARITY_EN = { C: 'Common', UC: 'Uncommon', R: 'Rare', U: 'Unique', E: 'Event' } as const; // 2026-12-16 만든 사람: 대소문자 섞어 쓰기. 이벤트는 오팔
const rarityChip = (d: CardDef): string => (d.rarity ? `<b class="irar r-${d.rarity}" aria-label="등급 ${RARITY[d.rarity]}">${RARITY_EN[d.rarity]}</b>` : '');
/** 종류 줄 한 줄: 등급 딱지 + 종류 + 덧붙는 정보 */
const kindHtml = (d: CardDef, extra = ''): string => `<p class="ikind">${rarityChip(d)}<span>${esc(kindLine(d))}${extra}</span></p>`;
/** 설명 글: 능력 딱지('선공')를 앞에 */
function effectHtml(d: CardDef): string {
  const abil = d.ability ? `<b class="iabil">${esc(d.ability)}</b>` : '';
  if (!d.text && !abil) return '';
  return `<p class="itext">${abil}${d.text ? esc(d.text) : ''}</p>`;
}

/** 깨짐 설명 (2026-12-16 만든 사람: 상세에 깨짐 설명도. 맨 아래 한 줄 띄고 '깨짐'과 같은 색으로) */
const shatterHtml = (d: CardDef): string => (d.kind === 'unit' && d.shatter ? `<p class="ishat">한 번에 ${d.shatter} 이상 체력이 깎이면 깨진다.</p>` : '');

/** 카드 한 장의 도감 쪽 (살펴보기와 덱 보기 창에서 같이 쓴다).
 *  2026-12-15 만든 사람: '내 필드의 빈 칸에 놓는다…' 같은 놓는 법 줄은 뺐다 (놓을 자리가 판에서 빛나니). 능력 이름('선공')을 설명 앞에 */
function cardDetail(d: CardDef, cur?: { atk: number; def: number; hp: number } | null, look: { free?: boolean; ascend?: number } = {}): string {
  const free = !!look.free;
  const cost = costOf(d) !== d.cost ? ` · 지금 비용 ${costOf(d)}` : '';
  return `<div class="irh"><b>${pageNo(d.id)}</b><span>재료 도감 · ${esc(d.faction)}</span></div>
      <div class="iplate f-${d.faction}"><div class="iart${artClass(skin(d.id, look))}"></div></div>
      <div class="ihead"><h3>${esc(d.name)}</h3>${d.id === 'mirage_image' ? '' : `<span class="istamp" title="비용">${free ? 0 : d.cost}</span>`}</div>
      ${kindHtml(d, cost)}
      ${d.kind === 'unit' ? statsLine(cur ? { ...d, ...cur } : d) : burstLine(d)}
      ${ORN}
      ${free ? '' : effectHtml(d)}
      ${teaseHtml(d)}
      ${shatterHtml(d)}`;
}

/** 덱 보기 창 (2026-12-15 만든 사람: 덱 아래 '카드 보기'를 누르면 덱 전체를 한눈에). 유닛은 비용 순, 그다음 전술·강화·건축물. 카드를 누르면 그 카드의 도감 쪽 */
/** 덱 틀을 닫는다: 이번에 'New' 딱지를 달고 보였던 그 세력의 카드는 다음에 열 때 새 카드가 아니다 */
const traySeen = (base: string): void => markSeen(deckPool(base).filter(isNewCard));
/** 덱 창의 내 덱 단추들 (2026-12-19). 처리했으면 true */
/** 내 덱 자리가 가득 찼을 때의 알림 (2027-01-02 만든 사람: '덱을 지워야만 새로 추가할 수 있게 알림 메시지가 뜨는 거야') */
const DECKS_FULL_MSG = `내 덱은 ${MAX_MY_DECKS}개까지입니다. 덱을 지워야 새 덱을 만들 수 있습니다.`;
function deckAct(act: string, id: string): boolean {
  const base = ui.deckView;
  const cur = ui.deckList ? findDeck(ui.deckList) : undefined;
  // 덱 틀: 틀의 카드를 누르면 선반으로 빠지고, 선반의 카드를 누르면 틀의 빈 칸으로 올라간다 (2027-01-01 만든 사람)
  // 덱의 표지: 표지를 누르면 고르는 중이 되고, 그때 틀의 카드를 누르면 옮기지 않고 그 카드가 표지가 된다
  if (act === 'tray-cover' && ui.deckEdit) {
    ui.trayPick = !ui.trayPick;
    ui.trayRename = false;
    ui.trayNote = ui.trayPick ? { msg: '표지로 삼을 카드를 틀에서 누릅니다.' } : null;
    sfx.tick();
    render();
    return true;
  }
  if (act === 'tray-out' && ui.deckEdit && ui.trayPick) {
    Object.assign(ui, { trayCover: id, trayPick: false, trayNote: { msg: `「${nameOf(id)}」을(를) 표지로 삼았습니다.` } });
    sfx.stamp();
    render();
    trayCoverFlash();
    return true;
  }
  if ((act === 'tray-out' || act === 'tray-in') && ui.deckEdit) {
    const e = ui.deckEdit;
    const n = e[id] ?? 0;
    ui.trayRename = false;
    ui.trayPick = false;
    if (act === 'tray-out') {
      if (n <= 0) return true;
      const before = trayCapture(ui.scale);
      e[id] = n - 1;
      ui.trayNote = { id };
      sfx.pick();
      render();
      trayFlip(before, [`t:${id}:${n - 1}`, `s:${id}`], ui.scale, () => sfx.put());
      return true;
    }
    // 선반의 카드를 한 번 누르면 'New' 딱지가 사라진다 (들어가지 못해도: 글 한 줄에 그 카드가 적힌다)
    markSeen([id]);
    const no = trayBlock(e, id);
    if (no) {
      ui.trayNote = { id, msg: no, bad: true };
      sfx.nope();
      render();
      trayShake(`s:${id}`);
      return true;
    }
    const before = trayCapture(ui.scale);
    e[id] = n + 1;
    ui.trayNote = { id };
    sfx.pick();
    render();
    trayFlip(before, [`s:${id}`, `t:${id}:${n}`], ui.scale, () => sfx.put());
    return true;
  }
  if (act === 'tray-name') {
    ui.trayRename = true;
    render();
    const inp = document.getElementById('dk-name') as HTMLInputElement | null;
    inp?.focus();
    inp?.select();
    return true;
  }
  switch (act) {
    case 'deck-tab':
      Object.assign(ui, { deckList: id, deckEdit: null });
      break;
    case 'deck-new': {
      // 보고 있는 덱을 복사해 새 내 덱을 만들고 바로 고친다 (덱 틀이 화면을 덮는다)
      // 내 덱 자리(둘째 · 셋째 줄의 열두 자리)가 가득 찼으면 만들지 않고 알린다
      if (decksFull()) {
        ui.err = DECKS_FULL_MSG;
        break;
      }
      const d = newDeck(base, cur?.cards);
      Object.assign(ui, { overlay: 'deck', deckBackTo: cur?.id ?? '', deckList: d.id, deckEdit: Object.fromEntries(d.cards), deckName: d.name, trayNote: null, trayRename: false, trayCover: '', trayPick: false, deckFresh: d.id });
      break;
    }
    case 'deck-edit':
      if (cur) Object.assign(ui, { overlay: 'deck', deckEdit: Object.fromEntries(cur.cards), deckName: cur.name, trayNote: null, trayRename: false, trayCover: cur.cover ?? '', trayPick: false, deckFresh: '' });
      break;
    case 'deck-save':
      if (cur && ui.deckEdit && !deckIssues(base, Object.entries(ui.deckEdit)).length) {
        // 고른 표지가 덱에서 빠졌으면 고르지 않은 것으로 (가장 비싼 카드가 표지가 된다)
        saveDeck(cur.id, Object.entries(ui.deckEdit), (ui.deckEdit[ui.trayCover] ?? 0) > 0 ? ui.trayCover : '');
        renameDeck(cur.id, ui.deckName);
        traySeen(base);
        Object.assign(ui, { overlay: null, deckEdit: null, deckFresh: '', trayRename: false });
        // 저장한 덱이 출전 덱이 된다
        roomSortie();
      }
      break;
    case 'deck-cancel':
      // 방금 '새 덱'으로 만든 덱을 고치다 취소하면 그 덱도 지운다 (전에는 '내 덱 N'이 남았다)
      if (ui.deckFresh && cur?.id === ui.deckFresh) {
        removeDeck(cur.id);
        ui.deckList = ui.deckBackTo;
      }
      traySeen(base);
      Object.assign(ui, { overlay: null, deckEdit: null, deckFresh: '', trayRename: false });
      // 출전 덱 화면은 언제나 지금 출전 덱을 보고 있다
      roomSync();
      break;
    case 'deck-del': {
      if (!cur) break;
      // 지우면 되돌릴 수 없다: 덱의 이름을 적은 창으로 묻는다 (2027-01-02 만든 사람: '지우기 확인 방식은 팝업으로').
      // 전에는 그 자리의 단추가 '정말 지우기'로 바뀌어, 같은 자리를 두 번 누르면 지워졌다
      const gone = cur.id;
      ask(
        `${deckName(base)}의 '${cur.name}' 덱을 지울까요?\n지운 덱은 되돌릴 수 없습니다.`,
        () => {
          removeDeck(gone);
          // 지운 자리에는 그 세력의 기본 덱이 펼쳐지고 출전 덱이 된다
          ui.deckList = '';
          roomSortie();
          render();
        },
        '지우기',
        '취소',
      );
      return true;
    }
    default:
      return false;
  }
  render();
  return true;
}

function deckViewHtml(): string {
  const dk = ALL_DECKS.find((x) => x.id === ui.deckView);
  if (!dk) return '';
  // 내 덱 (2026-12-19 만든 사람: 기본 덱에서 카드 구성을 바꿔 저장하고 그 덱으로 둔다). 숨은 덱(암흑물질)은 보기만
  const editable = DECKS.some((d) => d.id === dk.id);
  const cur = ui.deckList ? findDeck(ui.deckList) : undefined;
  const list: CardList = ui.deckEdit ? Object.entries(ui.deckEdit) : (cur?.cards ?? dk.cards);
  const countOf = (id: string) => list.find(([c]) => c === id)?.[1] ?? 0;
  const cards = list.filter(([, n]) => n > 0).map(([id, n]) => ({ d: getDef(id), n }));
  const total = cards.reduce((a, c) => a + c.n, 0);
  // 2026-12-15 만든 사람: 창 제목은 '플라스틱 기본 덱'처럼
  const title = editable ? `${dk.name} 덱` : `${dk.name} 기본 덱 · ${total}장`;
  // 고치는 중이면 종이 창이 아니라 덱 틀 (client/decktray.ts). 길게 눌러 카드를 크게 볼 때만 종이 창
  if (ui.deckEdit && editable && !ui.deckZoom) {
    const probs = deckIssues(dk.id, list);
    // 빈 칸은 틀이 보여 주고 Pow는 계기가 보여 준다. 그 밖의 문제(가진 것보다 많이 넣은 옛 덱)만 글로 적는다
    const plain = total === DECK_SIZE && listPoints(list) <= DECK_POINT_CAP;
    return trayHtml({ base: dk.id, name: ui.deckName, edit: ui.deckEdit, note: ui.trayNote, renaming: ui.trayRename, canSave: !probs.length, issue: plain ? (probs[0] ?? '') : '', nameMax: DECK_NAME_MAX, cover: coverOf(list, ui.trayCover), tie: `${dk.id}:${ui.deckList}`, picking: ui.trayPick });
  }
  // 그 밖에는 카드 한 장을 크게 볼 때뿐 (덱의 목록과 구성은 출전 덱 화면이 맡는다, 2027-01-01)
  if (!ui.deckZoom) return '';
  let body: string;
  {
    const d = getDef(ui.deckZoom);
    const n = countOf(d.id);
    body = `<div class="dzoom">
      <div class="iplate f-${d.faction}"><div class="iart${artClass(d.id)}"></div></div>
      <div class="dzinfo">
        <div class="dzhead"><h3 class="dzname">${esc(d.name)}</h3><span class="istamp" title="비용">${d.cost}</span></div>
        ${kindHtml(d, ` · 이 덱에 ${n}장${editable ? ` · 가진 카드 ${owned(d.id)}장` : ''}`)}
        ${d.kind === 'unit' ? statsLine(d) : burstLine(d)}
        <hr class="dzrule">${effectHtml(d)}
        ${teaseHtml(d)}
        ${shatterHtml(d)}
      </div>
    </div>`;
  }
  // × 는 '돌아가기': 덱 틀에서 왔으면 덱 틀로, 출전 덱 화면에서 왔으면 그 화면으로
  const close = CLOSE_X('deck-back').replace('aria-label="닫기" title="닫기"', 'aria-label="돌아가기" title="돌아가기"');
  // 카드 한 장을 볼 때는 창을 다른 창(규칙 등)만큼 좁게 (2026-12-15 만든 사람: '가. 좁은 창', 그림 20% 작게, 남는 폭은 설명 칸에)
  return `<div class="ov deckov"><div class="sheet deckview zoomed" role="dialog" aria-label="${esc(title)}">${close}<h2>${esc(title)}</h2>${ORN}<div class="sbody">${body}</div></div></div>`;
}

function inspectHtml(v: GameView): string {
  const t = ui.inspect;
  if (!t) return '';
  let id: string | null = null;
  let extra = '';
  let itemsHtml = '';
  let starBody = '';
  /** 판 위 헤일로의 지금 수치 (2026-12-16 만든 사람: 자라도 상세의 수치 줄이 늘 0/0/1이었다) */
  let cur: { atk: number; def: number; hp: number } | null = null;
  /** 그림 색 (사출 공장이 찍어낸 비용 0 인형, 2세대 이상 히드라) */
  let look: { free?: boolean; ascend?: number } = {};
  if (t.kind === 'hand') {
    const hc = v.players[ME].hand?.find((h) => h.uid === t.uid);
    id = hc?.defId ?? null;
    look = { free: hc?.free };
    // 담금질한 유닛 카드: 지금 수치를 알려 준다
    if (hc?.boost && id) {
      const ud = getDef(id) as UnitDef;
      extra = `담금질 +${hc.boost}: 지금 공격 ${ud.atk + hc.boost} · 체력 ${ud.hp + hc.boost}`;
    }
    // 사출 공장이 찍어낸 아크릴 인형 (2026-12-18): 비용 0
    if (hc?.free) extra = [extra, '사출 공장이 찍어낸 카드: 비용 0'].filter(Boolean).join(' · ');
    if (hc?.lent) extra = [extra, '빌린 카드: 덱을 섞어도 손에 남고, 쓰면 사라진다'].filter(Boolean).join(' · ');
  }
  if (t.kind === 'card') id = t.id;
  const back = t.kind === 'card' && t.back ? `<button class="iback" data-act="insp-back">← ${t.back.kind === 'slot' ? '유닛으로' : '돌아가기'}</button>` : '';
  if (t.kind === 'slot') {
    const u = v.players[t.side].slots[t.slot];
    const star = !u ? v.players[t.side].stars?.find((x) => x.slot === t.slot) : undefined;
    if (star) {
      // 별의 죽음 카드 (2026-12-06): 한 페이스 머물렀다가 터진다
      const f = FATE[star.kind];
      starBody = `<div class="irh"><b>${pageNo('dm_halo')}</b><span>재료 도감 · 암흑물질</span></div>
      <div class="iplate f-암흑물질"><div class="iart${artClass(`dm_${star.kind}`)}"></div></div>
      <div class="ihead"><h3>${esc(f.name)}</h3>${star.kind === 'hole' ? '<span class="istamp" title="비용">5</span>' : ''}</div>
      ${star.kind === 'hole' ? kindHtml(getDef('dm_hole')) : '<p class="ikind">암흑물질 별의 죽음</p>'}
      ${ORN}
      <p class="itext">${esc(starText(star.kind, star.power))}</p>`;
      extra = `${who(t.side)}의 ${ROMAN[t.slot]} 칸 · 다음 턴에 터진다. 그때까지 이 칸에는 유닛을 놓을 수 없다.`;
    } else if (!u) extra = `${who(t.side)}의 ${ROMAN[t.slot]} 칸 · 비어 있다. 공격할 때는 마주 보는 짝이 왼쪽부터 먼저 싸우고, 마주 볼 상대가 없는 유닛은 그다음에 나선다.`;
    else if (u.hidden) extra = '정체가 가려진 유닛이다. 결투에 나설 때 드러난다.';
    else {
      id = u.defId;
      look = { free: u.free, ascend: u.ascend };
      // 붙은 강화 (2026-12-03 만든 사람): 이름만 적던 것을 작은 카드로. 누르면 상세 화면이 그 강화 카드로 바뀐다
      itemsHtml = u.items.length
        ? `<div class="iitems"><p>붙은 강화</p>${u.items
            .map((iid) => {
              const idf = getDef(iid);
              // 붙은 자리에서 읽으니 '상대 유닛'은 뺀다 (착색: '상대 유닛 공격 −1' → '공격 −1')
              return `<button class="iitem" data-act="insp-item" data-id="${esc(iid)}"><span class="iithumb${artClass(iid)}"></span><span class="iitx"><b>${esc(idf.name)}</b><small>${esc((idf.short ?? '').replace(/^상대 (유닛 )?/, ''))}</small></span><span class="iigo" aria-hidden="true">›</span></button>`;
            })
            .join('')}</div>`
        : '';
      const items = '';
      const fd = u.faceDown ? '<br>상대에게 정체가 가려져 있다.' : '';
      const asc = u.ascend ? `<b>${esc(genName(nameOf(u.defId!), u.ascend))}</b> · 업그레이드로 ${genStepText(genBonus(u.ascend))}<br>` : '';
      const halo =
        u.stage !== undefined && u.fate && u.grown
          ? `<br>단계 ${u.stage}/${HALO_LAST}${u.stage >= HALO_LAST ? ' · 전투를 한 번 보낸 뒤 다음 턴에 죽는다' : ''}${RULES.darkDeath === 'burst' ? `<br>다 자라면 <b>초신성</b>으로 터져 ${u.fate === 'hole' ? '블랙홀' : '중성자별'}이 남고, 초신성 폭발(피해 ${u.grown.atk} · 수치 ${u.grown.def})을 손에 얻는다` : `<br>다 자라 죽으면 <b>${FATE[u.fate].name}</b> (${FATE[u.fate].why ? `${FATE[u.fate].why}: ` : ''}공격 ${u.grown.atk} · 방어 ${u.grown.def})`}${u.stage >= DWARF_FROM && u.stage < HALO_LAST ? '<br>지금 쓰러지면 백색왜성이 남는다' : ''}`
          : '';
      if (u.stage !== undefined && u.atk != null && u.def != null && u.maxHp != null) cur = { atk: u.atk, def: u.def, hp: u.maxHp };
      // 성장 (시즌 1): 지금까지 얻은 수치
      const grew = u.growth
        ? `<br>성장으로 ${(['atk', 'def', 'hp'] as HaloStat[]).filter((k) => u.growth![k]).map((k) => `${STAT_KO[k]} +${u.growth![k]}`).join(' · ')}`
        : '';
      // 온실 위의 유닛은 깨짐 수치도 오른다 (2026-12-08)
      const ud = getDef(u.defId!) as UnitDef;
      const tr = v.terrains[t.slot];
      const gh = ud.shatter && RULES.greenhouseShatter && tr?.site?.defId === 'greenhouse' && tr.site.owner === t.side ? `<br>온실 위: 깨짐 ${ud.shatter + RULES.greenhouseShatter}` : '';
      extra = `${asc}지금 공격 ${u.atk} · 방어 ${u.def} · 체력 ${u.hp}/${u.maxHp}${gh}${grew}${halo}${items}${fd}`;
    }
  }
  if (t.kind === 'land') {
    const tr = v.terrains[t.i];
    id = tr.site?.defId ?? (tr.defId === 'plain' ? null : tr.defId);
    const d = getDef(tr.defId);
    const cl = tr.controller === null ? tr.claim : null;
    const owner =
      tr.controller !== null
        ? tr.claim
          ? `${who(tr.controller)}의 땅 · ${tr.hold}턴째 점거. 지키는 유닛이 쓰러져도 맞은편에 상대 유닛이 없으면 그대로다`
          : `${who(tr.controller)}의 땅 · 점거 중단 (${tr.hold}턴에서 멈춤). 지키는 유닛이 없어 점거 턴이 늘지 않는다. 내 유닛을 다시 놓으면 이어 가고, 맞은편에 상대 유닛이 들어서면 풀린다`
        : cl
          ? `아직 주인이 없다. ${who(cl.side)}의 유닛이 먼저 자리를 잡았다 · ${cl.since <= v.turn ? '이번 턴을 버티면 다음 턴부터 점거' : '다음 턴부터 센다'}`
          : '아직 주인이 없다. 땅 앞 칸에 유닛을 놓고 한 턴을 버티면 다음 턴부터 점거한다';
    let site = '';
    if (tr.site) {
      const sd = getDef(tr.site.defId);
      site = `<br>건축물 <b>${esc(sd.name)}</b> (${who(tr.site.owner)})`;
    }
    const sel = ui.selected !== null ? v.players[ME].hand?.find((h) => h.uid === ui.selected)?.defId : undefined;
    const sd = sel ? getDef(sel) : null;
    const need = sd?.kind === 'site' ? `<br><b>${esc(sd.name)}: 이 땅에서는 점거 ${siteNeedFor(ui.state!, ME, t.i, sd as SiteDef)}턴이 필요하다.</b>` : '';
    extra = `<b>${ROMAN[t.i]} ${esc(d.name)}</b> · ${esc(d.text)}<br>${owner}.${site}${tr.debris ? `<br>잔해 ${tr.debris}개` : ''}${need}`;
  }
  if (t.kind === 'tactic') {
    const tc = v.players[t.side].tactics[t.i];
    // 전술 칸에는 번호가 없으니 자리로 부른다 (2026-12-16)
    const pos = ['왼쪽', '가운데', '오른쪽'][t.i] ?? `${t.i + 1}번째`;
    if (!tc) extra = `${t.side === ME ? '내' : '상대의'} ${pos} 전술 칸 · 비어 있다. 전술 카드는 여기에 뒷면으로 두고, 전투가 시작되기 전에 왼쪽 칸부터 열린다.`;
    else if (!tc.defId) extra = `상대의 ${pos} 전술 칸 · 뒷면. 전투가 시작되기 전에 열린다.`;
    else if (t.side !== ME) {
      id = tc.defId;
      extra = `상대의 ${pos} 전술 칸. 정찰 드론이 공개했다.`;
    }
    else {
      id = tc.defId;
      extra = `내 ${pos} 전술 칸. 상대에게는 뒷면만 보인다.`;
    }
  }
  let body = starBody;
  if (!body && id) body = cardDetail(getDef(id), cur, look);
  let hint = '';
  if (t.kind === 'hand' && ui.selected === t.uid) {
    const any = TARGETS.some(isTarget);
    const transit = ui.state?.players[ME].hand.find((h) => h.uid === t.uid)?.defId === 'dm_transit';
    // 2026-12-16 만든 사람: '표시된 자리를 누르세요' 같은 놓는 법 안내는 없앤다 (놓을 자리는 판에서 빛난다). 놓을 수 없는 까닭과 성간 이동의 두 단계 안내만 남긴다
    const say = transit ? (ui.moveFrom === null ? '옮길 내 유닛을 누르세요.' : '옮길 땅을 누르세요. 내 유닛이 있으면 자리를 바꿉니다. 고른 유닛을 다시 누르면 취소합니다.') : '';
    hint = any ? (say ? `<p class="ihint">${say}</p>` : '') : `<p class="ihint err">${esc(whyNot(t.uid) || '지금은 놓을 곳이 없다.')}</p>`;
  }
  return `<div class="inspect-wrap"><aside class="inspect" aria-label="카드 살펴보기">${CLOSE_X('close-insp', 'iclose')}${back}${body}${extra ? `<p class="iextra">${extra}</p>` : ''}${itemsHtml}${hint}</aside></div>`;
}

// ── 놓을 곳 ──
function actionFor(target: Target, uid = ui.selected): Action | null {
  if (uid === null || !ui.state) return null;
  const c = ui.state.players[ME].hand.find((h) => h.uid === uid);
  if (!c) return null;
  const d = getDef(c.defId);
  if (target.slot !== undefined) {
    if (d.kind === 'unit') return { type: 'summon', card: c.uid, slot: target.slot };
    // 성간 이동 (2026-12-05): 내 유닛을 고른 뒤 옮길 땅을 고른다. 첫 단계에서는 '옮길 수 있는 유닛'을 가리려고 아무 다른 칸을 넣어 본다
    if (d.id === 'dm_transit') {
      const from = uid === ui.selected ? ui.moveFrom : null;
      if (from === null) return { type: 'equip', card: c.uid, slot: target.slot, to: target.slot === 0 ? 1 : 0 };
      return target.slot === from ? null : { type: 'equip', card: c.uid, slot: from, to: target.slot };
    }
    if (d.kind === 'item' && !ENEMY_ITEMS.has(d.id)) return { type: 'equip', card: c.uid, slot: target.slot };
  }
  if (target.enemy !== undefined && d.kind === 'item' && ENEMY_ITEMS.has(d.id)) return { type: 'equip', card: c.uid, slot: target.enemy };
  // 오버클럭처럼 양쪽에 쓰는 강화는 상대 유닛에도
  if (target.enemy !== undefined && d.kind === 'item' && BOTH_ITEMS.has(d.id)) return { type: 'equip', card: c.uid, slot: target.enemy, enemy: true };
  if (target.tactic !== undefined && d.kind === 'spell') return { type: 'spell', card: c.uid, slot: target.tactic };
  if (target.land !== undefined) {
    if (d.kind === 'terrain') return { type: 'terrain', card: c.uid, index: target.land };
    if (d.kind === 'site') return { type: 'site', card: c.uid, index: target.land };
  }
  return null;
}
function isTarget(target: Target): boolean {
  if (!canAct()) return false;
  const a = actionFor(target);
  return !!a && checkAction(ui.state!, ME, a) === null;
}
/** 놓을 수 있는 모든 자리: 내 필드·상대 유닛·땅 (필드 수만큼)과 전술 필드 (전술 필드 수만큼) */
const TARGETS: Target[] = [
  ...LANES.flatMap((i): Target[] => [{ slot: i }, { enemy: i }, { land: i }]),
  ...Array.from({ length: RULES.tactics }, (_, i): Target => ({ tactic: i })),
];
/** 이 카드로 둘 수 있는 수들 (자리마다 하나, 둘 수 있는지는 따지지 않는다) */
const actionsFor = (uid: number): Action[] => TARGETS.map((t) => actionFor(t, uid)).filter((a): a is Action => !!a);
/** 이 손 안 카드를 지금 놓을 자리가 하나라도 있나 */
function playable(uid: number): boolean {
  return actionsFor(uid).some((a) => checkAction(ui.state!, ME, a) === null);
}
function whyNot(uid: number): string {
  const errs = actionsFor(uid).map((a) => checkAction(ui.state!, ME, a) ?? '');
  const rank = (e: string) => (e.includes('점거') && e.includes('턴') ? 0 : e.includes('코스트가 모자') ? 1 : 2);
  return errs.filter(Boolean).sort((x, y) => rank(x) - rank(y))[0] ?? '';
}

// ── 탁자 크기 맞추기 ──
let refitTries = 0;
let refitTimer = 0;
function fit(): boolean {
  const tbl = document.getElementById('table');
  if (!tbl) return false;
  const cs = getComputedStyle($app);
  const pl = parseFloat(cs.paddingLeft);
  const pt = parseFloat(cs.paddingTop);
  // 아이폰 홈 화면 앱은 돌린 직후 #app 크기를 늦게(또는 틀리게) 알려 준다. 실제 보이는 화면(visualViewport) 크기와 견줘 작은 쪽을 쓴다.
  const vv = window.visualViewport;
  const vw = Math.min($app.clientWidth, vv ? vv.width : window.innerWidth, window.innerWidth);
  const vh = Math.min($app.clientHeight, vv ? vv.height : window.innerHeight, window.innerHeight);
  const pw = vw - pl - parseFloat(cs.paddingRight);
  const ph = vh - pt - parseFloat(cs.paddingBottom);
  // 앱이 밖에 나가 있거나 막 돌아온 아이폰은 화면 크기를 0(또는 비정상)으로 알려 줄 때가 있다. 그 값으로 맞추면 칸 너비가 NaN이 되어
  // 필드의 네 칸이 한 줄로 쌓인다 (2026-12-13 만든 사람의 화면). 그때는 맞추지 않고 조금 뒤에 다시 본다
  if (!(pw > 80) || !(ph > 80)) {
    refitLater();
    return false;
  }
  refitTries = 0;
  // 휴대폰 가로 화면은 16:9보다 길쭉하다(약 19.5:9). 탁자를 그 비율만큼 가로로 늘려 양옆이 비지 않게 한다.
  // 반대로 16:9보다 세로가 긴 화면(16:10 노트북, 채팅 옆 창)은 세로를 720까지 늘린다.
  const wide = pw / ph > BASE_W / BASE_H;
  const tw = wide ? Math.min(1280, Math.round((BASE_H * pw) / ph)) : BASE_W;
  const th = wide ? BASE_H : Math.min(720, Math.round((BASE_W * ph) / pw));
  // 필드 칸은 카드 모양(3:4)만큼만 넓다. 칸 높이에서 카드 크기를 구하고, 네 칸이 쓰고 남는 너비는 양옆 기둥과 손 안에 준다.
  //   필드 높이 = 탁자 − 위 8 − 아래 158(손 안) · 칸 = 안쪽 여백 6×2 + 상대 카드 + 땅 띠 60 + 내 카드 + 사이 6×2 · 카드 바깥 3×2
  const slotH = (th - 166 - 12 - 60 - 12) / 2;
  const cardW = Math.floor((slotH - 6) * 0.75);
  const laneW = cardW + 18;
  const fieldW = RULES.slots * laneW + (RULES.slots - 1) * 10;
  // 기둥은 156~280. 기둥이 280을 넘을 만큼 남으면 필드 둘레(가죽 판)가 넓어진다
  const rw = Math.max(156, Math.min(280, Math.floor((tw - fieldW - 32) / 2)));
  const changed = tw !== ui.tw || th !== ui.th;
  ui.th = th;
  ui.tw = tw;
  ui.rw = rw;
  ui.mw = tw - 2 * rw - 32;
  // 필드가 좁으면(세로가 긴 화면) 칸을 줄여 맞춘다
  const lw = Math.min(laneW, Math.floor((ui.mw - (RULES.slots - 1) * 10) / RULES.slots));
  tbl.style.setProperty('--lw', `${lw}px`);
  // 손 안 띠: 필드 아래에서 오른쪽 기둥 밑까지
  ui.hw = ui.mw + 16 + rw;
  tbl.style.setProperty('--hw', `${ui.hw}px`);
  tbl.classList.toggle('wide-rail', rw >= 190);
  // 16:9 화면(아이폰 SE, 데스크톱 창)은 기둥이 205쯤이라 봉인과 Shuffle을 한 줄에 두려면 조금씩 줄인다
  tbl.classList.toggle('tight-rail', rw >= 190 && rw < 250);
  tbl.style.width = `${tw}px`;
  tbl.style.height = `${th}px`;
  tbl.style.setProperty('--th', `${th}px`);
  tbl.style.setProperty('--rw', `${rw}px`);
  tbl.style.setProperty('--mw', `${ui.mw}px`);
  const s = Math.max(0.2, Math.min(pw / tw, ph / th));
  ui.scale = s;
  tbl.classList.toggle('bleed', Math.abs(pw - tw * s) < 2 && Math.abs(ph - th * s) < 2);
  tbl.style.transform = `translate(${(pl + (pw - tw * s) / 2).toFixed(1)}px, ${(pt + (ph - th * s) / 2).toFixed(1)}px) scale(${s.toFixed(4)})`;
  const rot = document.getElementById('rotate');
  if (rot) rot.hidden = ui.rotateOk || !(window.innerHeight > window.innerWidth && window.innerWidth < 700);
  return changed;
}
// 화면 크기가 바뀌면 다시 맞춘다. 아이폰은 돌린 뒤 크기가 몇 번에 나눠 바뀌어서, 바로·조금 뒤·한참 뒤 세 번 맞춘다.
function refit(): void {
  if (fit() && document.getElementById('board')) render();
}
let refitTimers: number[] = [];
function refitSoon(): void {
  refitTimers.forEach(clearTimeout);
  refit();
  // 앱으로 돌아온 아이폰은 크기를 늦게 알려 줄 때가 있어 2초, 3.5초 뒤에도 한 번씩 (2026-12-13)
  refitTimers = [120, 400, 1000, 2000, 3500].map((ms) => window.setTimeout(refit, ms));
}
/** 크기를 아직 못 믿을 때: 맞을 때까지 0.3초마다 다시 본다 (최대 30번) */
function refitLater(): void {
  if (refitTimer || refitTries >= 30) return;
  refitTries++;
  refitTimer = window.setTimeout(() => {
    refitTimer = 0;
    refit();
  }, 300);
}
window.addEventListener('resize', refitSoon);
window.addEventListener('orientationchange', refitSoon);
window.visualViewport?.addEventListener('resize', refitSoon);
window.addEventListener('pageshow', refitSoon);
window.addEventListener('focus', refitSoon);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refitTries = 0;
    refitSoon();
  }
});
if ('ResizeObserver' in window) new ResizeObserver(refitSoon).observe($app);

/** 전체 화면 (안드로이드 크롬·데스크톱에서 된다. 아이폰 사파리와 일부 앱 안 브라우저는 막혀 있다) */
const canFullscreen = () => !!document.fullscreenEnabled;
/** 설정 단추의 톱니바퀴 (2026-12-02: 세 줄 아이콘이 무엇인지 알아보기 어렵다는 만든 사람 의견) */
/** 닫기 단추: 어디서나 같은 동그란 × (그림 선) */
const CLOSE_X = (act: string, cls = '') =>
  `<button class="xclose${cls ? ` ${cls}` : ''}" data-act="${act}" aria-label="닫기" title="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
const GEAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 2.6h3.4l.5 2.6a7.4 7.4 0 0 1 1.9 1.1l2.5-.9 1.7 2.9-2 1.8a7.4 7.4 0 0 1 0 2.2l2 1.8-1.7 2.9-2.5-.9a7.4 7.4 0 0 1-1.9 1.1l-.5 2.6h-3.4l-.5-2.6a7.4 7.4 0 0 1-1.9-1.1l-2.5.9-1.7-2.9 2-1.8a7.4 7.4 0 0 1 0-2.2l-2-1.8 1.7-2.9 2.5.9a7.4 7.4 0 0 1 1.9-1.1z"/><circle cx="12" cy="12" r="3.1"/></svg>`;
/** 웹앱의 버전과 새 버전 확인 (설치한 앱이 새 버전을 받았는지 보려고). 웹앱이 아닌 페이지에는 없다 */
let updMsg = '';
const materialsUpdate = () => (window as unknown as { materialsUpdate?: (force: boolean) => Promise<string> }).materialsUpdate;
function buildLine(): string {
  const v = document.querySelector('meta[name="materials-app"]')?.getAttribute('content');
  if (!v) return '';
  const when = document.querySelector('meta[name="materials-built"]')?.getAttribute('content');
  const btn = materialsUpdate() ? ` <button class="opt" data-act="update-check">최신 버전 업데이트</button>` : '';
  return `<p class="fine build">버전 ${esc(when ?? '')} · ${esc(v.slice(0, 7))}${btn}${updMsg ? ` ${esc(updMsg)}` : ''}</p>`;
}
const UPD_MSG: Record<string, string> = {
  latest: '최신 버전입니다.',
  busy: '확인하는 중입니다. 잠시 뒤에 다시 눌러 주세요.',
  updating: '새 버전을 받았습니다. 다시 엽니다.',
  offline: '인터넷에 연결되어 있지 않습니다.',
  error: '확인하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.',
  skip: '설치한 웹앱에서만 확인할 수 있습니다.',
};
function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => {});
    return;
  }
  void document.documentElement
    .requestFullscreen()
    .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => {});
}
document.addEventListener('fullscreenchange', () => {
  fit();
  render();
});

/** 기본 빠르기: 1배속도 이만큼 빠르게 (2026-12-03 만든 사람: 1배속이 조금 느리다, 10~15%) */
// 2026-12-03 만든 사람: 1.12 → 1.1, 2026-12-27: 다시 그 1.1배쯤인 1.2. 이 빠르기를 '×1'로 보인다 (화면에는 배수만, 실제 빠르기는 배수 × TEMPO)
const TEMPO = 1.2;
/** 고를 수 있는 재생 배수 (2026-12-03 만든 사람: ×2 대신 ×1.6) */
const SPEEDS = [1, 1.6];
const pace = () => ui.speed * TEMPO;

// ── 그리기 ──
let lastOverlay: Overlay = null;
/** 첫 화면 · 출전 덱 화면 아래 가운데의 알림 줄은 4초 뒤 사라진다 (2026-12-20 만든 사람: '시나리오 준비 중'이 계속 남았다) */
const NOTE_MS = 4000;
let noteTimer = 0;
let noteShown = '';
function noteLife(): void {
  if (ui.screen === 'game' || !ui.err) {
    noteShown = '';
    return;
  }
  if (ui.err === noteShown) return;
  noteShown = ui.err;
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => {
    if (ui.screen !== 'game' && ui.err === noteShown) {
      ui.err = '';
      noteShown = '';
      render();
    }
  }, NOTE_MS);
}

function render(): void {
  if (!document.getElementById('table')) {
    $app.innerHTML = `<div id="table" class="table"><div id="board"></div><div id="fx"></div><div id="stage" hidden></div><div id="talk" aria-live="polite"></div><div id="coach" aria-live="polite"></div><div id="ov"></div></div>
      <div id="rotate" hidden><div class="rot-card"><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="18" y="6" width="28" height="48" rx="5"/><path d="M8 40 a26 26 0 0 0 26 18" /><path d="M30 54 l5 4 -4 4"/></svg><p>휴대폰을 <b>가로로</b> 돌려 주세요.<br>탁자가 가로로 펼쳐집니다.</p><button class="btn" data-act="rotate-ok">그대로 보기</button></div></div>`;
    fit();
  }
  // 인트로가 덮고 있는 동안은 탁자만 두고 그리지 않는다: 첫 화면의 움직임(등급 · 편지)이 가려진 채 지나가지 않게
  if (introOn()) return;
  stageSpeed(pace(), ui.speed);
  if (ui.moveFrom !== null && (ui.selected === null || ui.state?.players[ME].hand.find((h) => h.uid === ui.selected)?.defId !== 'dm_transit')) ui.moveFrom = null;
  const board = document.getElementById('board')!;
  let drew = false;
  if (ui.screen !== 'game') motionReset();
  // 화면이 바뀌면 옛 화면을 떼어 치운다 (client/shift.ts). 판을 펴고 걷는 소리는 누르지 않아도(친구가 들어왔을 때) 난다
  const moved = shiftScene(ui.screen);
  if (moved === 'lay') sfx.spread();
  else if (moved === 'clear') sfx.sweep();
  else if (moved === 'page') sfx.turn();
  if (moved) {
    rewardFlush();
    finaleStop();
  }
  shiftPanel();
  if (ui.screen === 'select') {
    // 첫 화면에 올 때마다 등급 조건을 본다. 오르면 전령에 편지가 생긴다
    const up = checkRank({ tutorialDone: tutorialDone() });
    if (up.length) {
      ui.err = `${rankName(up[up.length - 1])}에 올랐습니다. 메시지를 확인해 주세요.`;
      rewardRank();
    }
    noteLife();
    board.innerHTML = homeHtml();
    // '친구와 대전'을 누를 수 있는 화면: 잠든 대전 서버를 미리 깨운다
    pvpWake();
  }
  else if (ui.screen === 'decks') board.innerHTML = deckRoomHtml();
  else if (ui.screen === 'shop') {
    // 같은 칸을 다시 그릴 때(카드를 산 뒤)는 진열장을 밀어 둔 자리를 지킨다
    const was = board.querySelector<HTMLElement>(':scope > .shop .sp-case');
    const keep = was && was.dataset.tab === ui.shopTab ? was.scrollTop : 0;
    board.innerHTML = shopScreenHtml();
    const now = board.querySelector<HTMLElement>('.sp-case');
    if (now && keep) now.scrollTop = keep;
  }
  else if (ui.screen === 'map') board.innerHTML = mapHtml();
  else if (ui.screen === 'scene') board.innerHTML = sceneHtml();
  else if (ui.screen === 'pvp') board.innerHTML = pvpHtml();
  else if (!stageIsOpen()) {
    motionBefore(ui.scale, gen);
    board.innerHTML = boardHtml(ui.view!);
    drew = true;
  }
  // 카드를 골랐으면 놓을 수 없는 칸을 가라앉힌다 (놓을 자리 표시, 2026-12-03)
  document.getElementById('table')!.classList.toggle('picking', ui.screen === 'game' && ui.selected !== null && canAct());
  tutTick();
  // 레슨 판은 끝나도 결과 창 대신 안내자(이리스)가 말한다 (졸업 판도)
  if (ui.tut && ui.overlay === 'over') ui.overlay = null;
  const ov = document.getElementById('ov')!;
  const oldBody = ov.querySelector<HTMLElement>('.sbody');
  const sameSheet = !!oldBody && lastOverlay === ui.overlay;
  const atEnd = !oldBody || oldBody.scrollTop + oldBody.clientHeight >= oldBody.scrollHeight - 6;
  const oldTop = oldBody?.scrollTop ?? 0;
  const winHtml = ui.screen === 'game' ? overlayHtml(ui.view!) : overlayHtml(null);
  const ovHtml = winHtml + askHtml();
  shiftWindow(winHtml ? ui.overlay : null, sheetPage(), !!ui.ask);
  // 창이 떠 있으면 첫 화면의 알림 줄을 창 위에 (2026-12-20: 레슨을 마치고 목록 창으로 돌아올 때 보상 도착 알림이 가리지 않게)
  ov.innerHTML = ovHtml + (ovHtml && ui.screen === 'select' && ui.err ? `<p class="hm-note over" role="status">${esc(ui.err)}</p>` : '');
  const newBody = ov.querySelector<HTMLElement>('.sbody');
  if (newBody) {
    if (ui.overlay === 'log' && (!sameSheet || atEnd)) newBody.scrollTop = newBody.scrollHeight;
    else if (sameSheet) newBody.scrollTop = oldTop;
  }
  lastOverlay = ui.overlay;
  // 가속기도 다른 화면처럼 왼쪽 위의 「첫 화면」으로 나간다 (2027-01-02 만든 사람: '연금술 가속기도 왼쪽 상단에 첫화면 버튼 나오게 하고 우측 상단 x 버튼은 빼')
  syncDraw(ui.overlay === 'draw', `<button class="hm-back" data-act="close" aria-label="첫 화면으로">${HM_ICON.back}<span>첫 화면</span></button>`);
  drawCoach();
  // 결투 무대가 열려 있으면 보드는 다시 그리지 않으므로 이름 맞추기도 건너뛴다 (무대는 제 이름을 스스로 맞춘다).
  // 동전이 도는 동안 사건마다 탁자 전체를 다시 재면 레이아웃을 다시 계산해 끊긴다 (2026-12-03)
  if (!stageIsOpen()) fitNames(document.getElementById('table')!);
  if (drew) motionAfter(pace(), ui.speed);
  // 보상이 움직임을 등록한 뒤에 전환이 한꺼번에 건다
  rewardAfter(ui.screen === 'select' && !ovHtml, ui.scale);
  shiftAfter(ui.inspect ? JSON.stringify(ui.inspect) : '');
  persist();
}
/** 창 안의 쪽: 덱 창에서 카드를 크게 보거나 덱을 고치는 중 */
const sheetPage = () => (ui.overlay !== 'deck' ? '' : ui.deckZoom ? `zoom ${ui.deckZoom}` : ui.deckEdit ? 'edit' : '');

/** 무작위 칸 조각마다 그림에서 알아볼 곳 (그림 너비·높이의 %): 유리 용 머리, 강철 거신병 머리와 가슴, 실리콘 머리들, 플라스틱 입, 암흑물질 블랙홀 */
const RND_FOCUS: Record<string, [number, number]> = {
  prism_dragon: [44, 32],
  colossus_prototype: [50, 36],
  multicore_hydra: [52, 38],
  plastic_leviathan: [44, 42],
  dm_sgra: [50, 46],
};
/** 조각 속 그림의 너비 (칸 너비의 %)와 알아볼 곳을 둘 자리 (가운데에서 칸 너비의 %) */
const RND_ART = 62;
const RND_REACH = 31;
/** 덱 네 장 (출전 덱 고르기와 친구 대전 들어가기에서 같이 쓴다) */
/** 친구 대전에 초대받아 들어갈 때의 덱 고르기: 세력 넷과 무작위. 세력마다 마지막으로 출전한 덱을 쓴다 (내 덱이면 이름이 붙는다).
 *  2026-12-20까지는 첫 화면, 2026-12-31까지는 출전 덱 화면도 이 줄이었다 */
function deckGrid(): string {
  const deck = (d: (typeof DECKS)[number]) => {
    const my = activeDeck(d.id);
    return `<div class="dslot"><button class="deck${ui.pick === d.id ? ' on' : ''} f-${d.faction}" data-act="pick-my" data-id="${d.id}" aria-pressed="${ui.pick === d.id}">
      <span class="dart${artClass(my ? coverOf(my.cards, my.cover) || d.apex : d.apex)}"></span>${my ? `<span class="dmine">${esc(my.name)}</span>` : ''}
      <span class="dname">${esc(d.name)}</span>
      <span class="dquote">${esc(d.blurb ?? d.epigraph ?? d.pitch)}</span>
    </button></div>`;
  };
  const rnd = `<div class="dslot"><button class="deck rnd${ui.pick === 'random' ? ' on' : ''}" data-act="pick-my" data-id="random" aria-pressed="${ui.pick === 'random'}" aria-label="무작위: 판을 열 때 덱을 뽑는다">
      ${rndArtHtml()}
      <span class="dname">무작위</span>
      <span class="dquote">판마다 네 덱 가운데 하나</span>
    </button></div>`;
  return `<div class="decks">${DECKS.map(deck).join('')}${rnd}</div>`;
}

/** '무작위'의 그림: 덱마다 대표 그림을 잘라 모아 '열어 보기 전까지는 모든 덱' (2026-12-05).
 *  2026-12-16 만든 사람: 가운데에서 가장자리로 뻗는 조각. 2026-12-31: 암흑물질은 상대로만, 내 무작위는 고를 수 있는 네 덱의 네 조각 */
function rndArtHtml(): string {
  const n = DECKS.length;
  const far = (a: number) => [50 + 300 * Math.cos(a), 50 + 300 * Math.sin(a)];
  const edge = (k: number) => -Math.PI / 2 - Math.PI / n + (2 * Math.PI * k) / n;
  const secs = DECKS.map((d, k) => {
    const [x0, y0] = far(edge(k));
    const [x1, y1] = far(edge(k + 1));
    const mid = -Math.PI / 2 + (2 * Math.PI * k) / n;
    // 2026-12-16 만든 사람: '너무 크게 잘려 무엇인지 알 수 없다' → 그림을 통째로 줄여(칸 너비의 RND_ART%) 알아볼 곳(RND_FOCUS)을 조각 한가운데에 둔다
    const [fx, fy] = RND_FOCUS[d.apex] ?? [50, 40];
    const px = (50 + RND_REACH * Math.cos(mid)).toFixed(1);
    const py = (50 + RND_REACH * Math.sin(mid)).toFixed(1);
    return `<i class="sec" style="clip-path:polygon(50% 50%,${x0.toFixed(1)}% ${y0.toFixed(1)}%,${x1.toFixed(1)}% ${y1.toFixed(1)}%)"><i class="${artClass(d.apex).trim()}" style="left:${px}%;top:${py}%;width:${RND_ART}%;transform:translate(-${fx}%,-${fy}%)"></i></i>`;
  }).join('');
  const cuts = DECKS.map((_, k) => {
    const [x, y] = far(edge(k));
    return `<line x1="50" y1="50" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
  }).join('');
  return `<span class="dart rnd">${secs}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${cuts}</svg><b aria-hidden="true">?</b></span>`;
}

/** 휴대폰 브라우저로 웹 게임을 열었다: 화면이 작게 깨지니 홈 화면 앱으로 하게 알린다 (만든 사람 2026-12-04: "앱 구동은 필수") */
function installHint(): string {
  const hosted = /(^|\.)onrender\.com$|(^|\.)githack\.com$/.test(location.hostname);
  const standalone = matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!hosted || standalone || NATIVE) return '';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return '앱으로 하세요: Safari 아래쪽 <b>공유</b> 단추 → <b>홈 화면에 추가</b><br>그다음 홈 화면의 Materials를 여세요.';
  if (/Android/.test(ua)) return '앱으로 하세요: 브라우저 메뉴 → <b>홈 화면에 추가</b>(앱 설치)<br>그다음 홈 화면의 Materials를 여세요.';
  return '';
}

// ── 첫 화면 (2026-12-20 만든 사람: 덱 고르기가 첫 화면이 되어선 안 된다. 브리핑룸을 은근하게) ──
// 왼쪽 내 정보(배지·이름·등급과 다음 등급 조건·전적·출전 덱), 가운데 게임 방식 셋, 오른쪽 튜토리얼·메시지·재료 상점·연금술 가속기
const HM_ICON = {
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4 11-11 3 3-11 11z"/><path d="M14 7l3 3"/></svg>',
  // 시스템 메시지의 배지: 평면의 단순한 편지 봉투 선 (2026-12-20 만든 사람: NPC가 보낸 것이 아니면 편지 모양 배지, 평면적이고 단순하게)
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5h17v11h-17z"/><path d="M3.5 6.8l8.5 6.6 8.5-6.6"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
};
/** 등급 덩어리 (돌멩이·구리·은·금) n개 */
const ORE: Record<Tier, [string, string]> = { beginner: ['#a8a399', '#5f5a52'], expert: ['#e0905c', '#86401f'], master: ['#eef1f4', '#7f8994'], alchemist: ['#ffe28e', '#a8761a'] };
function ores(i: number): string {
  const r = rankOf(i);
  const [hi, lo] = ORE[r.tier];
  const one = `<svg viewBox="0 0 14 12" aria-hidden="true"><path d="M1.5 8.2 3.4 3.1 8.6 1.4 12.6 4.2 12.1 9.1 6.6 10.9Z" fill="${lo}"/><path d="M3.4 3.1 8.6 1.4 12.6 4.2 7.4 5.6Z" fill="${hi}"/><path d="M3.4 3.1 7.4 5.6 6.6 10.9 1.5 8.2Z" fill="${hi}" opacity=".55"/></svg>`;
  return `<span class="hm-ore" aria-hidden="true">${one.repeat(r.step)}</span>`;
}
// 덤 도전(이리스의 시험 II)은 튜토리얼 완료에 세지 않는다
const tutorialDone = () => LESSONS.filter((L) => !L.extra).every((L) => tutDone().includes(L.id));
/** 출전 덱: 섬네일 카드, 작은 글씨 이름, Pow (2026-12-20 만든 사람: 기본 덱은 8코스트 유닛(암흑물질은 랜드마크), 내 덱은 맨 앞 카드) */
function sortie(): { cover: string | null; label: string; pow: number | null } {
  // 무작위는 '유리'처럼 '무작위'만 쓰고, 설명과 Pow는 없이 (2026-12-20 만든 사람)
  if (ui.pick === 'random') return { cover: null, label: '무작위', pow: null };
  const d = ALL_DECKS.find((x) => x.id === ui.pick) ?? DECKS[0];
  const my = activeDeck(d.id);
  return { cover: my ? coverOf(my.cards, my.cover) || d.apex : d.apex, label: `${d.name}·${my ? my.name : '기본 덱'}`, pow: listPoints(my ? my.cards : getDeck(d.id).cards) };
}
function homeHtml(): string {
  const next = nextRank({ tutorialDone: tutorialDone() });
  const r = myRank();
  const sd = sortie();
  const badge = mailBadge();
  // 오른쪽 단추: 탁자 위에 놓인 물건. 메시지의 수는 붉은 봉랍에
  const prop = (act: string, src: string, name: string, n = 0) =>
    `<button class="hm-prop${n ? ' has-new' : ''}" data-act="${act}" aria-label="${name}${n ? `, 새 메시지 ${n}` : ''}"><span class="hm-obj"><img src="${src}" alt="" draggable="false">${n ? `<b class="hm-wax">${n}</b>` : ''}</span><span class="hm-pl">${name}</span></button>`;
  // 전적은 배지를 누르면 뜨는 '내 기록'에 (2026-12-20 만든 사람)
  // 다음 등급과 의뢰는 탁자에 놓인 종이 쪽지 (2026-12-20 만든 사람: 쪽지로 붙는 방식은 좋았다, 표현이 성에 안 찼을 뿐.
  // 쪽지 · 압정 · 집게 그림은 만든 사람이 준 것, assets/notes · scripts/notes-cut.py). 채운 조건은 펜으로 긋듯 줄을 긋는다
  const rankNote = `<div class="hm-pp pp-rank">${
    next
      ? `<h4>다음 등급 · <b>${esc(rankName(next.index))}</b></h4><ul>${next.reqs.map((q) => `<li class="${q.have >= q.need ? 'ok' : ''}"><span>${esc(q.label)}</span><b>${q.have}/${q.need}</b></li>`).join('')}</ul>`
      : '<h4>다음 등급은 준비 중입니다</h4>'
  }</div>`;
  // 퀘스트는 NPC가 의뢰한다: 의뢰한 NPC의 배지가 쪽지에 붙는다. 쪽지 그림 둘을 번갈아
  const quests = activeQuests()
    .map(({ quest: q, have }, k) => {
      const done = have >= q.need;
      const act = done ? `<button class="hm-qget" data-act="q-get" data-id="${q.id}">받기</button>` : `<button class="hm-qx" data-act="q-cancel" data-id="${q.id}" aria-label="퀘스트 취소: ${esc(q.title)}">×</button>`;
      const npc = heroByChar(q.npc);
      return `<div class="hm-pp pp-slip pp-s${(k % 2) + 1}${done ? ' pp-done' : ''}" data-q="${q.id}"><span class="hm-npc${artClass(npc.art)}" title="${esc(npc.name)}"></span><span class="hm-qt"><b>${esc(q.title)}</b><small>${esc(npc.name)}의 의뢰 · ${have}/${q.need}</small></span>${act}</div>`;
    })
    .join('');
  const op = (act: string, name: string, sub: string, art: string, seal: string, extra = '') =>
    `<button class="hm-op${seal ? ' sealed' : ''}${extra}" data-act="${act}" aria-label="${name}: ${sub}${extra ? ', 준비 중' : ''}"><span class="hm-art">${art}</span>${extra ? '<i class="hm-tag">준비 중</i>' : ''}<b>${name}</b><small>${sub}</small>${seal}</button>`;
  const cut = (ids: string[]) => ids.map((id) => `<i class="${artClass(id).trim()}"></i>`).join('');
  return `<div class="select home">
    <button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>
    ${purseHtml()}
    <header class="title hm-t"><h1 class="logo">${TITLE_SVG}</h1></header>
    <section class="hm-me" aria-label="내 정보">
      <div class="hm-who">
        <button class="hm-face${artClass(myFace())}" data-act="face-open" aria-label="배지 바꾸기"></button>
        <div class="hm-id">
          <button class="hm-name" data-act="name-open" aria-label="이름 바꾸기: ${esc(myName())}">${esc(myName())}${HM_ICON.pen}</button>
          <div class="hm-rank">${ores(r)}${esc(rankName(r))}</div>
        </div>
      </div>
      <div class="hm-notes">${rankNote}${quests}</div>
      <div class="hm-sec hm-sortie"><h3 class="hm-h">출전 덱</h3>
        <button class="hm-deck" data-act="deck-room" aria-label="출전 덱: ${esc(sd.label)}, 바꾸기">
          <span class="hm-thumb${sd.cover ? artClass(sd.cover) : ' rnd'}">${sd.cover ? '' : '<b>?</b>'}</span>
          <span class="hm-dtx"><b>${esc(sd.label)}</b>${sd.pow === null ? '' : `<small>Pow ${sd.pow}</small>`}</span><span class="hm-chev" aria-hidden="true">›</span>
        </button>
      </div>
    </section>
    <div class="hm-ops">
      ${op('scenario', '시나리오: 시즌 1', `별이 지는 밤 · ${clearedStages(SEASON).length}/${scNow().stages.length}`, `<i class="${artClass('hero_dark').trim()} one"></i>`, '<span class="seal en sto hm-seal"><span>Story</span></span>')}
      ${op('pvp-create', '멀티플레이', '친구와 방 코드로', `<span class="cut2">${cut(['hero_glass', 'hero_steel'])}</span>`, '<span class="seal en dfd hm-seal"><span class="w">Battle</span></span>')}
      ${op('play', '싱글플레이', 'AI 상대를 골라 한 판', `<span class="cut3">${cut(['hero_pip', 'hero_rico', 'hero_hagen'])}</span>`, '<span class="seal en hm-seal"><span>Play</span></span>')}
    </div>
    <nav class="hm-side" aria-label="메뉴">${prop('tut-list', PROP_BOOK, '튜토리얼')}${prop('mail-open', PROP_INK, '메시지', badge)}${prop('shop', PROP_POUCH, '재료 상점')}${prop('draw-open', PROP_ORE, '연금술 가속기')}</nav>
    ${ui.err && !ui.overlay ? `<p class="hm-note" role="status">${esc(ui.err)}</p>` : ui.err ? '' : installHint() ? `<p class="hm-note">${installHint()}</p>` : ''}
  </div>`;
}

/** 출전 덱 화면에서 보고 있는 덱을 출전 덱으로 삼는다. 쓸 수 없는 내 덱(옛 덱에 가진 것보다 많이 든 카드 등)은 그대로 둔다 */
function roomSortie(): void {
  if (ui.deckView === 'random') {
    ui.pick = 'random';
    return;
  }
  if (!DECKS.some((d) => d.id === ui.deckView)) return;
  const d = ui.deckList ? findDeck(ui.deckList) : undefined;
  if (ui.deckList && (!d || deckIssues(ui.deckView, d.cards).length)) return;
  setActive(ui.deckView, d?.id ?? '');
  Object.assign(ui, { pick: ui.deckView, myDeck: ui.deckView });
}

/** 출전 덱 화면의 '보고 있는 덱'을 지금 출전 덱에 맞춘다 (화면을 열 때, 덱 틀에서 취소하고 돌아올 때) */
function roomSync(): void {
  const rnd = ui.pick === 'random';
  Object.assign(ui, { deckView: rnd ? 'random' : ui.pick, deckList: rnd ? '' : (activeDeck(ui.pick)?.id ?? ''), deckZoom: null });
}
/** 덱을 풀었을 때 표지 뒤로 비치는 카드 둘: 표지 다음으로 비싼 카드들 */
const peekOf = (cards: CardList, cover: string): string[] =>
  cards
    .filter(([id, n]) => n > 0 && id !== cover)
    .map(([id]) => getDef(id))
    .sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name, 'ko'))
    .slice(0, 2)
    .map((d) => d.id);
/** 출전 덱을 바꿨을 때: 새 덱의 매듭이 풀려 끈이 떨어지고 묶였던 카드가 살짝 흐트러진다 (뒤의 카드 두 장이 비친다). 전에 고른 덱은 다시 묶인다.
 *  초록 끈이 새 덱에 늘어지고, 오른쪽의 짧은 정보가 새로 들어선다.
 *  2027-01-02 만든 사람: '고른 덱의 매듭이 풀어지고 묶인 카드들이 살짝 흐트러져서 뒤에 겹친 카드들이 조금 보이게 되는 애니메이션'.
 *  모습은 CSS가 정한다 (.rd-tile.out = 풀린 모습). 여기서는 새 덱을 '묶인 모습'에서, 옛 덱을 '풀린 모습'에서 시작하게만 한다 */
function roomFly(before = ''): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const now = document.querySelector<HTMLElement>('#board .rd-tile.out');
  const old = [...document.querySelectorAll<HTMLElement>('#board .rd-tile[data-id]')].find((e) => e.dataset.id === before && e !== now);
  now?.classList.add('tied');
  old?.classList.add('loose');
  void now?.offsetWidth;
  now?.classList.remove('tied');
  old?.classList.remove('loose');
  document.querySelector<HTMLElement>('.rd-tile.out .rd-tag')?.animate([{ transform: 'translateY(-40%) scaleY(0.2)', opacity: 0 }, { transform: 'translateY(0) scaleY(1.14)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'ease-out' });
  document.querySelector<HTMLElement>('.rd-out')?.animate([{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
}

/** 덱 보관함 (2027-01-01, 여섯째 모습). 만든 사람: '기본적으로는 네 세력의 기본 덱을 포함해서 내가 커스텀 해둔 팩들이 다 어딘가에 놓여 있고,
 *  그중 하나를 골라서 기본 출전 덱으로 세팅한다. 이게 잘 보여야 돼', 이어 '유리, 강철, 실리콘, 플라스틱 이렇게 꼭 범주를 나눌 필요 있을까?
 *  무작위도 저런 내 세력이랑 똑같이 표현하면 더 단순하고 직관적이지 않을까?', '오른쪽에 그 덱의 대표 이미지가 다시 엄청 크게 뜨는데 그럴 필요가
 *  전혀 없어. 덱 내부에 들어있는 상세 카드들을 조금 작게라도 보여주는 방법도 있고, 등급별 카드 수량을 보여준다거나 아주 간략한 정보로'.
 *  왼쪽: 세력의 묶음 없이 모든 덱이 같은 모양으로 놓인다. 한 줄에 여섯: 첫 줄에 기본 덱 넷 · 무작위 · 새 덱, 둘째 줄부터 내 덱 (2027-01-02, 아래 타일을 만드는 곳에).
 *  누른 덱에 '출전' 딱지가 옮겨 찍힌다. 오른쪽: 출전 덱의 이름, 그 덱에 든 카드 서른넷을 작게 늘어놓은 것, 등급별 장 수, Pow, 단추.
 *  새 덱은 오른쪽 단추로 (기본 덱이면 '이 덱으로 새 덱 만들기', 내 덱이면 '복사').
 *  거쳐 온 것 (docs/design.md 열셋~열일곱): 세력별 책장 + 다 펼친 종이 → 비뚤게 놓은 꾸러미 → 나무 틀의 칸 → 가운데 세우는 진열 → 세력 묶음 2×2 + 큰 출전 덱 */
function deckRoomHtml(): string {
  const rnd = ui.pick === 'random';
  const sortieKey = rnd ? 'random' : `${ui.pick}:${activeDeck(ui.pick)?.id ?? ''}`;
  // 출전 표식: 전투에서 내 카드에 늘어져 있는 것과 같은 초록 끈 (2027-01-01 만든 사람: "'출전'이라는 글자 대신에 … 같은 표식을 선택된 덱에 늘어뜨리는 건 어떨까?")
  const tag = '<i class="rd-tag" aria-hidden="true"><b></b></i>';
  const tile = (base: (typeof DECKS)[number], deck: MyDeck | null): string => {
    const key = `${base.id}:${deck?.id ?? ''}`;
    // 기본 덱의 이름표는 세력 이름, 내 덱은 제 이름
    const name = deck ? deck.name : base.name;
    const out = key === sortieKey;
    // 쓸 수 없는 내 덱(가진 것보다 많이 든 옛 덱)은 누르면 바로 고치러 간다
    const broken = !!deck && deckIssues(base.id, deck.cards).length > 0;
    const cover = deck ? coverOf(deck.cards, deck.cover) || base.apex : base.apex;
    return `<button class="rd-tile${out ? ' out' : ''}${broken ? ' broken' : ''}" data-act="room-pick" data-id="${key}" aria-pressed="${out}" aria-label="${esc(base.name)} ${esc(deck ? deck.name : '기본 덱')}${out ? ', 출전 덱' : broken ? ', 고쳐야 쓸 수 있는 덱' : ''}">${deckObjHtml(base.id, key, cover, name, '', peekOf(deck?.cards ?? base.cards, cover))}${out ? tag : ''}${broken ? '<i class="rd-warn" aria-hidden="true">!</i>' : ''}</button>`;
  };
  // 한 줄에 여섯 (2027-01-02 만든 사람: '좌우 여백을 조금만 더 주면서 … 첫 줄에 각 세력 기본 덱이 하나씩 나오고 무작위가 나오고
  // 그 다음에 가장 끝 오른쪽에 새 덱 버튼이 나오는 거지. 그 새 덱 버튼은 위치가 움직이지 않고 거기 고정돼 있고 만드는 덱은 그 다음 줄부터').
  // 첫 줄: 네 세력의 기본 덱, 무작위, 새 덱을 만드는 빈 묶음(늘 그 자리). 둘째 · 셋째 줄: 내 덱이 만든 차례로 (세력을 가리지 않고 열둘까지).
  // 전에는 세력의 기본 덱 바로 뒤에 그 세력의 내 덱이 끼어들었고 빈 묶음이 맨 끝으로 밀려났다
  const mine = allMyDecks();
  const tiles = DECKS.map((b) => tile(b, null)).join('');
  const mineTiles = mine.map((d) => tile(DECKS.find((b) => b.id === d.base)!, d)).join('');
  // 무작위를 풀면 네 세력의 덱이 한 장씩 부채처럼 펴진다: 세력마다 무작위에 쓰기로 한 덱의 표지
  // (2027-01-02 만든 사람: '무작위 … 꾸러미가 풀릴 때 그냥 빈 카드가 벌어지는데 그거 말고 다른 방법 없을까?').
  // 뒤의 카드는 바깥 왼쪽 · 바깥 오른쪽 · 안 왼쪽 · 안 오른쪽 차례라, 왼쪽부터 유리 · 강철 · 실리콘 · 플라스틱으로 보이게 놓는다
  const rndCover = (b: (typeof DECKS)[number]): string => { const d = randomDeck(b.id); return d ? coverOf(d.cards, d.cover) || b.apex : b.apex; };
  const rndPeek = DECKS.length === 4 ? [DECKS[0], DECKS[3], DECKS[1], DECKS[2]].map(rndCover) : [];
  const random = `<button class="rd-tile rd-rnd${rnd ? ' out' : ''}" data-act="room-pick" data-id="random" aria-pressed="${rnd}" aria-label="무작위${rnd ? ', 출전 덱' : ''}">${deckObjHtml('random', 'random', '', '무작위', rndArtHtml(), rndPeek)}${rnd ? tag : ''}</button>`;
  // 첫 줄 끝의 빈 묶음: 누르면 지금 출전 덱을 복사해 새 덱을 만들고 바로 고친다 (무작위가 출전 덱이면 마지막에 고른 세력의 기본 덱).
  // 둘째 · 셋째 줄이 다 차면(열둘) 만들지 않고 덱을 지워야 한다고 알린다. 오른쪽의 단추(복사, 이 덱으로 새 덱 만들기)도 같다
  const blank = `<button class="rd-tile rd-new" data-act="room-new" aria-label="새 덱 만들기"><span class="dk blank"><i class="dk-back b1"></i><i class="dk-back b2"></i><i class="dk-card"><span class="rm-plus" aria-hidden="true"></span></i><span class="dk-plate rd-nm">새 덱</span></span></button>`;
  // 오른쪽: 지금 출전 덱을 짧게 (이름, 든 카드 서른넷). Pow는 든 카드 바로 윗줄의 오른쪽에 수로만
  // (2027-01-01 만든 사람: '파워 표시가 오른쪽 상단의 자원 보유 현황이랑 너무 겹치더라. 좀 내려서 다시 정렬해봐')
  let out: string;
  if (rnd) {
    // 무작위: 세력마다 어느 덱을 쓸지 고르는 상자. 누르면 그 세력의 덱(기본 덱과 내 덱)이 죽 뜬다
    // (2027-01-02 만든 사람: '말림 단추 누르면 선택지 뜨는 그런 박스를 만들어서 지금 갖고 있는 덱들이 쭈루룩 뜨고 그 중에 선택할 수 있게').
    // 정해 둔 적이 없는 세력은 마지막으로 출전한 덱(없으면 기본 덱)이고, 한번 고르면 그대로 남는다 (collection.ts의 randomDeck)
    const thumb = (id: string): string => `<i class="rd-oc${artClass(id)}" aria-hidden="true"></i>`;
    const uses = DECKS.map((b, k) => {
      const cur = randomDeck(b.id);
      const open = ui.rndOpen === b.id;
      const opt = (d: MyDeck | null): string => {
        const on = (d?.id ?? '') === (cur?.id ?? '');
        const bad = !!d && deckIssues(b.id, d.cards).length > 0;
        return `<button class="rd-opt${on ? ' on' : ''}" role="option" aria-selected="${on}" data-act="rnd-set" data-id="${b.id}:${d?.id ?? ''}"${bad ? ' disabled' : ''}>${thumb(d ? coverOf(d.cards, d.cover) || b.apex : b.apex)}<span>${esc(d ? d.name : '기본 덱')}</span>${bad ? '<em>고쳐야 씁니다</em>' : ''}</button>`;
      };
      // 목록은 아래로 펼친다. 아래쪽 두 세력은 덱이 많아 화면 밖으로 나가게 되면 위로 펼친다 (아래로 들어가는 줄 수: 셋째 세력 넷, 넷째 세력 셋)
      const opts = [null, ...myDecks(b.id)];
      const menu = open ? `<div class="rd-menu${opts.length > [9, 9, 4, 3][k] ? ' up' : ''}" role="listbox" aria-label="${esc(b.name)}의 덱">${opts.map(opt).join('')}</div>` : '';
      return `<li${open ? ' class="open"' : ''}><b>${emblemSvg(b.id)}${esc(b.name)}</b><button class="rd-sel" data-act="rnd-open" data-id="${b.id}" aria-haspopup="listbox" aria-expanded="${open}" aria-label="${esc(b.name)}: ${esc(cur ? cur.name : '기본 덱')}">${thumb(rndCover(b))}<span>${esc(cur ? cur.name : '기본 덱')}</span></button>${menu}</li>`;
    }).join('');
    out = `<h2>무작위</h2><p class="rd-sub"><span>판마다 네 세력 가운데 하나.<br>세력마다 쓸 덱을 고를 수 있습니다.</span></p><ul class="rd-uses">${uses}</ul>`;
  } else {
    const base = DECKS.find((x) => x.id === ui.pick) ?? DECKS[0];
    const cur = activeDeck(base.id);
    const list: CardList = cur?.cards ?? base.cards;
    // 덱에 든 카드 서른넷을 작게: 덱 틀과 같은 차례 (비용, 그 안에서 유닛 · 전술 · 강화, 건축은 맨 뒤)
    const kindAt: Record<string, number> = { unit: 0, spell: 1, item: 2, site: 3 };
    const cards = list.filter(([, n]) => n > 0).map(([id, n]) => ({ d: getDef(id), n }));
    const sorted = [...cards].sort((a, b) => Number(a.d.kind === 'site') - Number(b.d.kind === 'site') || a.d.cost - b.d.cost || (kindAt[a.d.kind] ?? 9) - (kindAt[b.d.kind] ?? 9) || a.d.name.localeCompare(b.d.name, 'ko'));
    // 레어와 유니크 뒤에는 덱 틀의 선반처럼 등급 빛깔의 후광
    const mini = sorted.map(({ d, n }) => `<i class="rd-m k-${d.kind}${d.rarity === 'R' || d.rarity === 'U' ? ` r-${d.rarity}` : ''}${artClass(d.id)}"></i>`.repeat(n)).join('');
    // 내 덱은 기본 덱에서 몇 장을 바꿨는지 한 줄로
    const baseN = new Map(base.cards);
    const swapped = cur ? cur.cards.reduce((a, [id, n]) => a + Math.max(0, n - (baseN.get(id) ?? 0)), 0) : 0;
    // 으뜸 단추는 고치기. 기본 덱은 고칠 수 없으니 그 덱으로 새 덱을 만든다. 자리가 가득 차도 단추는 그대로 있고, 누르면 덱을 지워야 한다고 알린다
    const foot = cur
      ? '<button class="btn" data-act="deck-del">지우기</button><button class="btn" data-act="deck-new">복사</button><button class="btn primary" data-act="deck-edit">고치기</button>'
      : '<button class="btn primary" data-act="deck-new">이 덱으로 새 덱 만들기</button>';
    const pts = listPoints(list);
    const pow = `<span class="rd-powt${pts > DECK_POINT_CAP ? ' over' : ''}">Pow <b>${pts}</b><i>/${DECK_POINT_CAP}</i></span>`;
    out = `<h2>${esc(base.name)} <span>${esc(cur ? cur.name : '기본 덱')}</span></h2>
      <p class="rd-sub"><span>${cur ? (swapped ? `기본 덱에서 ${swapped}장 바꿈` : '기본 덱과 같음') : esc(base.blurb ?? base.epigraph ?? base.pitch)}</span>${pow}</p>
      <div class="rd-mini" role="img" aria-label="덱에 든 카드">${mini}</div>
      <div class="rm-foot">${foot}</div>`;
  }
  return `<div class="select deckroom">
    <button class="hm-back" data-act="home" aria-label="첫 화면으로">${HM_ICON.back}<span>첫 화면</span></button>
    <button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>
    ${purseHtml()}
    <h2 class="rm-h">덱 보관함</h2>
    <section class="rd-all" aria-label="덱 보관함"><div class="rd-grid">${tiles}${random}${blank}${mineTiles}</div><p class="rd-hint${ui.err && !ui.overlay ? ' off' : ''}">대전과 시나리오에 사용할 덱을 선택합니다.</p></section>
    <section class="rd-out" aria-label="출전 덱"><p class="rd-cap">출전 덱</p>${out}</section>
    ${ui.err && !ui.overlay ? `<p class="hm-note" role="status">${esc(ui.err)}</p>` : ''}
  </div>`;
}

/** Play 창의 상대 덱·상대 실력 (2026-12-05 만든 사람: 혼자 할 때만 뜻이 있으니 Play를 누르면 Battle 창과 같은 꼴의 창으로) */
function playSheetBody(): string {
  const opp = [{ id: 'random', name: '무작위' }, ...DECKS]
    .map((t) => `<button class="opt${ui.aiDeck === t.id ? ' on' : ''}" data-act="pick-ai" data-id="${t.id}" aria-pressed="${ui.aiDeck === t.id}">${esc(t.name)}</button>`)
    .join('');
  const LEVELS: [AiLevel, string][] = [
    ['intro', '입문'],
    ['basic', '기본'],
    ['master', '마스터'],
  ];
  const lv = LEVELS.map(([id, name]) => `<button class="opt${ui.aiLevel === id ? ' on' : ''}" data-act="pick-level" data-id="${id}" aria-pressed="${ui.aiLevel === id}">${name}</button>`).join('');
  return `<div class="bsheet psheet">
      <section><h3>상대 덱</h3><div class="opts">${opp}</div></section>
      <section><h3>상대 실력</h3><div class="opts">${lv}</div></section>
    </div>
    <div class="bbtn pgo"><button class="btn primary" data-act="play-go">시작</button></div>`;
}

function ledgerHtml(v: GameView, side: Side): string {
  const p = v.players[side];
  const att = v.attacker === side;
  const h = heroFor(side, p.deckId);
  const menu =
    ui.emote === side
      ? side === ME
        ? `<div class="emotes" role="menu" aria-label="감정 표현">${EMOTES.map((e) => `<button class="emo" role="menuitem" data-act="emote" data-key="${e.key}">${e.label}</button>`).join('')}</div>`
        : `<div class="emotes one" role="menu"><button class="emo" role="menuitem" data-act="mute">${ui.oppMuted ? '대사 켜기' : '대사 끄기'}</button></div>`
      : '';
  const end = v.winner === null ? '' : v.winner === side ? ' won' : ' fallen';
  return `<section class="ledger ${side === ME ? 'me' : 'opp'}${end}">
    <header><b>${side === ME ? '나' : '상대'}</b><span class="fac">${esc(deckName(p.deckId))}</span><span class="role ${att ? 'att' : 'dfd'}">${att ? '공격' : '방어'}</span></header>
    <div class="hero-row">
      <button class="portrait f-${esc(deckName(p.deckId))}" data-act="portrait" data-side="${side}" aria-label="${esc(h.title)} ${esc(h.name)}${side === ME ? ' · 감정 표현' : ' · 대사 끄기'}">
        <span class="pimg${artClass(h.art)}"><i>${esc(h.name[0])}</i></span><span class="pframe"></span><span class="pname">${esc(h.name)}</span>
      </button>
      <div class="vit">
        <div class="life${p.life <= 0 ? ' out' : ''}" title="라이프 ${Math.max(0, p.life)}">${p.life <= 0 ? HEART_OUT : HEART}<b>${Math.max(0, p.life)}</b></div>
        <div class="soul" title="코스트 ${p.souls}">${GEM}<b>${p.souls}</b></div>
      </div>
    </div>
    ${menu}
    <div class="cnt"><span>덱 <b>${p.deckCount}</b></span><span>손 <b>${p.handCount}</b></span>
      <button class="dump" data-act="discard" data-side="${side}" aria-label="${who(side)} 매립지 ${p.discardCount}장">${DUMP}<b>${p.discardCount}</b></button></div>
  </section>`;
}

const isHl = (side: Side, slot: number) => !!ui.hl.refs?.some((r) => r.side === side && r.slot === slot);
const looking = (t: Inspect) => JSON.stringify(t) === JSON.stringify(ui.inspect);

function slotHtml(v: GameView, side: Side, i: number): string {
  const u = v.players[side].slots[i];
  const attrs = `data-act="slot" data-side="${side}" data-slot="${i}"`;
  const tgt = (side === ME ? isTarget({ slot: i }) : isTarget({ enemy: i })) ? ' target' : '';
  const duel = isHl(side, i) ? ' duel' : '';
  const lk = (v.winner !== null && v.winner !== side ? (side === AI ? ' fallen up' : ' fallen') : '') + (looking({ kind: 'slot', side, slot: i }) ? ' looking' : '') + (side === ME && ui.moveFrom === i ? ' moving' : '');
  const star = !u ? v.players[side].stars?.find((x) => x.slot === i) : undefined;
  if (star) {
    // 별의 죽음 카드 (2026-12-06): 다 자란 헤일로가 죽은 칸에 한 페이스 머문다
    const f = FATE[star.kind];
    return `<button class="slot unit star s-${star.kind} f-암흑물질${duel}${lk}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, ${esc(f.name)}, 다음 턴에 터진다">
    <span class="uart${artClass(`dm_${star.kind}`)}"></span>
    <span class="slip"><i class="pin"></i>${nameStrip(f.name, 'snm')}<span class="bdg"><i class="snext">곧 붕괴</i></span></span>
  </button>`;
  }
  if (!u) return `<button class="slot empty${tgt}${duel}${lk}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, 비어 있음"><span class="num">${ROMAN[i]}</span></button>`;
  if (u.hidden) {
    return `<button class="slot unit hidden${u.items.length ? ' enh' : ''}${duel}${lk}" ${attrs} data-u="${u.uid}" aria-label="${who(side)} ${i + 1}번 칸, 가려진 유닛"><span class="cback"><span>?</span></span>${u.items.length ? `<span class="chips"><i>강화 ${u.items.length}</i></span>` : ''}</button>`;
  }
  const d = getDef(u.defId!) as UnitDef;
  const uname = genName(d.name, u.ascend);
  // 강화는 유닛 하나에 하나라 '강화 1' 대신 그 이름을 적는다 (2026-12-03 만든 사람). 착색도 같은 색 (깎인 수치가 빨갛게 보인다)
  // 신기루 (2026-12-16): 반쯤 비치는 허상. 비용·토큰 표시 없이
  const mir = d.id === 'mirage_image';
  const chips = [...u.items.map((iid) => `<i class="ich">${esc(nameOf(iid))}</i>`), u.token && !mir ? '<i>토큰</i>' : '', u.faceDown ? '<i class="fd">숨음</i>' : ''].join('');
  const now = { atk: u.atk ?? d.atk, def: u.def ?? d.def, hp: u.hp ?? d.hp };
  const halo = u.stage !== undefined && u.fate ? haloMarks(u.stage, u.fate) : '';
  const fateSay = u.fate ? `, 다 자라 죽으면 ${FATE[u.fate].name}` : '';
  // 강화가 붙은 유닛 (2026-12-15 만든 사람: 겹친 카드): 얇은 카드 한 장이 뒤에 비껴 겹쳐 보인다 (style.css .enh)
  const enh = u.items.length ? ' enh' : '';
  return `<button class="slot unit f-${d.faction}${enh}${mir ? ' mirage' : ''}${tgt}${duel}${lk}" ${attrs} data-u="${u.uid}" aria-label="${who(side)} ${i + 1}번 칸, ${esc(uname)}, 공격 ${now.atk} 방어 ${now.def} 체력 ${now.hp}${fateSay}">
    <span class="uart${artClass(skin(d.id, u))}"></span>${mir ? '' : `<span class="ucost tagc">${d.cost}</span>`}${halo}
    ${chips ? `<span class="chips">${chips}</span>` : ''}
    <span class="slip"><i class="pin"></i>${nameStrip(uname, 'snm')}<span class="bdg">${badges(now, { atk: d.atk, def: d.def, hp: d.hp, maxHp: u.maxHp ?? d.hp })}</span></span>
  </button>`;
}

// ── 암흑 헤일로 (2026-12-05, docs/dark-matter.md): 판 위 카드에 단계 눈금과 '지금 죽으면 맞을 죽음' 표지 ──
// 죽음은 공격과 방어 가운데 높은 쪽으로 정해지는데 (2026-12-06 백색왜성을 뺐다), 계산하지 않아도 보이게 표지로 바로 알린다 (만든 사람: '화면에서 직관적으로 보여야')
const FATE: Record<StarDeath, { name: string; why: string; svg: string }> = {
  nova: { name: '초신성', why: '', svg: '<circle cx="10" cy="10" r="2.6" fill="#fff6d8"/><path d="M10 2.5V6M10 14v3.5M2.5 10H6M14 10h3.5M4.7 4.7l2.4 2.4M12.9 12.9l2.4 2.4M15.3 4.7l-2.4 2.4M7.1 12.9l-2.4 2.4" stroke="#ffd36a" stroke-width="1.5" stroke-linecap="round"/>' },
  neutron: { name: '중성자별', why: '방어가 공격보다 높다', svg: '<path d="M5 15.5L15 4.5" stroke="#9fe0ff" stroke-width="2.4" stroke-linecap="round" opacity="0.75"/><circle cx="10" cy="10" r="2.2" fill="#ffffff"/><ellipse cx="10" cy="10" rx="6.5" ry="3.2" fill="none" stroke="#9fe0ff" stroke-width="0.9" opacity="0.7"/>' },
  hole: { name: '블랙홀', why: '궁수자리 A*', svg: '<ellipse cx="10" cy="10" rx="8" ry="2.6" fill="none" stroke="#ffb36a" stroke-width="1.6"/><circle cx="10" cy="10" r="4.6" fill="#000" stroke="#ffe0b0" stroke-width="1"/>' },
};
/** 주사위 눈 (3×3 칸 가운데 점이 찍히는 자리) */
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/**
 * 입체 주사위 (2026-12-20 만든 사람: 평면적이다, 실제 입체 주사위를 던지는 듯한 느낌으로).
 * 정육면체 여섯 면에 눈(마주 보는 면의 합 7: 앞 1 · 뒤 6 · 위 5 · 아래 2 · 오른쪽 3 · 왼쪽 4)을 찍고,
 * 나온 눈 n이 앞을 보도록 돌린다. 장면을 비스듬히 눕혀 위와 오른쪽 면이 보이고, 위는 밝게 오른쪽은 어둡게 칠한다
 */
const DIE_TURN: Record<number, [number, number, number, number]> = {
  // n: [rotateX, rotateY, 위에 오는 면, 오른쪽에 오는 면]
  1: [0, 0, 5, 3],
  2: [90, 0, 1, 3],
  3: [0, -90, 5, 6],
  4: [0, 90, 5, 1],
  5: [-90, 0, 6, 3],
  6: [0, 180, 5, 4],
};
function die3(n: number): string {
  const [rx, ry, top, right] = DIE_TURN[n] ?? DIE_TURN[1];
  const face = (k: number) => `<div class="cf f${k}${k === top ? ' sh-top' : k === right ? ' sh-side' : ''}">${pips(k)}</div>`;
  return `<div class="d3" aria-label="${n}"><i class="dshadow" aria-hidden="true"></i><div class="toss"><div class="tilt"><div class="cube" style="--rx:${rx}deg;--ry:${ry}deg">${[1, 2, 3, 4, 5, 6].map(face).join('')}</div></div></div></div>`;
}
function pips(n: number): string {
  const on = new Set(PIPS[n] ?? []);
  return `<span class="pips" aria-label="${n}">${Array.from({ length: 9 }, (_, k) => `<i${on.has(k) ? ' class="on"' : ''}></i>`).join('')}</span>`;
}
/** 별의 죽음 카드가 다음 턴에 할 일 */
function starText(kind: StarDeath, power: number): string {
  // 결투 밖에서 치는 효과는 '~에 n의 피해를 입힌다' (docs/card-text.md, 방어만큼 줄어드는 것까지 이 말에 든다. 2026-12-16 만든 사람)
  if (kind === 'nova') return `다음 턴에 터져 모든 상대 유닛에 ${power}의 피해를 입힌다.`;
  if (kind === 'neutron') return `다음 턴에 터져 공격·방어 ${power}점을 내 유닛들에 한 점씩 무작위로 나눠 준다.`;
  return '다음 턴에 가까운 유닛을 삼켜 그 비용만큼 상대 라이프를 깎고 내 라이프를 회복한 뒤 사라진다.';
}
function haloMarks(stage: number, fate: StarDeath): string {
  // 놓으면 바로 분자운(단계 1)이니 눈금은 분자운부터 초거성까지 (2026-12-16)
  const pips = Array.from({ length: HALO_LAST }, (_, k) => `<i class="${k + 1 <= stage ? 'on' : ''}${k + 1 === HALO_LAST ? ' last' : ''}"></i>`).join('');
  const f = FATE[fate];
  return `<span class="hstage${stage >= HALO_LAST ? ' end' : ''}" aria-hidden="true">${pips}</span><span class="hfate ${fate}" title="지금 죽으면 ${f.name}"><svg viewBox="0 0 20 20" aria-hidden="true">${f.svg}</svg></span>`;
}

/** 열 하나 = 땅 하나. 땅 판화가 열 전체의 바탕이 되고, 위에 상대 유닛, 가운데 땅 띠, 아래에 내 유닛이 선다 */
function laneHtml(v: GameView, i: number): string {
  const t = v.terrains[i];
  const ctrl = t.controller === null ? 'none' : t.controller === ME ? 'me' : 'opp';
  const tgt = isTarget({ land: i }) ? ' target' : '';
  const duel = ui.hl.terrain === i ? ' duel' : '';
  const lk = looking({ kind: 'land', i }) ? ' looking' : '';
  // 땅 띠 (2026-12-03 만든 사람): 번호·'빈 땅'·지형 효과를 없앴다. 누구 땅인지는 띠 전체를 은은하게 물들이고,
  // 건축물이 서면 그 그림을 깔고 효과만 작게 적는다 (띠 테두리 빛 = 건축물 주인). 잔해는 작은 딱지, 점거 턴은 빈 땅에서만 네 칸 막대로
  let inner = '<span class="ltint"></span>';
  let cls = t.controller === null ? '' : t.controller === ME ? ' ctl-me' : ' ctl-opp';
  let label = t.controller === null ? '빈 땅' : `${who(t.controller)}가 점거한 땅 ${t.hold}턴${!t.claim && RULES.land === 'presence' ? ', 점거 중단' : ''}`;
  if (t.site) {
    const sd = getDef(t.site.defId);
    cls += ` has-site ${t.site.owner === ME ? 'own-me' : 'own-opp'}`;
    let fx = `<span>${esc((sd.short ?? '').replace(/,\s*\d+턴 뒤 마천루$/, ''))}</span>`;
    // 마천루 골조: 주인이 그 땅을 3턴 점거하면 마천루가 된다
    if (sd.id === 'skyscraper_frame') fx += `<span>${t.controller === t.site.owner ? `${3 - (t.site.age ?? 0)}턴 후 마천루` : '되찾으면 마천루로'}</span>`;
    inner = `<span class="lbg${artClass(sd.id)}"></span>${inner}<span class="lfx">${fx}</span>`;
    label += `, ${who(t.site.owner)}의 ${sd.name}`;
  } else {
    // 건축물이 없는 땅: '빈 땅'·'점거 중'과 점거 턴 점 넷 (2026-12-03 만든 사람: 가운데가 텅 비어 어색했다, 막대 대신 점)
    // 누가 점거했는지는 띠 색과 점 색으로 보인다 (2026-12-03 만든 사람: '내 땅'·'상대 땅' 대신 '점거 중')
    // 서 있으면 점거 (2026-12-16 만든 사람): 주인 없는 땅에 먼저 선 유닛이 있으면 그쪽 색으로 '다음 턴 점거'(이번 턴을 버티면) 또는 '자리 잡는 중'(점거가 풀린 턴, 다음 턴부터 센다)
    const cl = t.controller === null ? t.claim : null;
    if (cl) cls += cl.side === ME ? ' pend-me' : ' pend-opp';
    // 2026-12-16 만든 사람: 점거하던 유닛이 쓰러져 땅에 유닛이 없으면 '점거 중단' (점거 턴도 늘지 않는다)
    const halted = t.controller !== null && !t.claim && RULES.land === 'presence';
    const name = t.controller !== null ? (halted ? '점거 중단' : '점거 중') : cl ? (cl.since <= v.turn ? '다음 턴 점거' : '자리 잡는 중') : '빈 땅';
    if (cl) label = `${who(cl.side)}의 유닛이 ${cl.since <= v.turn ? '이번 턴을 버티면 다음 턴부터 점거' : '자리를 잡았다. 다음 턴부터 센다'}`;
    const dots = t.controller === null ? '' : `<span class="lhold">${[0, 1, 2, 3].map((k) => `<i${k < t.hold ? ' class="on"' : ''}></i>`).join('')}</span>`;
    inner += `<span class="lmid"><b>${name}</b>${dots}</span>`;
  }
  if (t.debris) {
    cls += ' deb';
    inner += `<span class="ldeb">잔해 ${t.debris}</span>`;
    label += `, 잔해 ${t.debris}`;
  }
  const band = `<button class="land${cls}${tgt}${lk}" data-act="land" data-i="${i}" aria-label="${esc(label)}">${inner}</button>`;
  return `<div class="lane c-${ctrl}${duel}"><span class="lart${artClass(t.defId)}"></span>${slotHtml(v, AI, i)}${band}${slotHtml(v, ME, i)}</div>`;
}

/** 전술 칸: 상자 없이 탁자 가장자리에 놓인 봉인 명령서 셋. 상대 것은 위 가장자리, 내 것은 아래 가장자리.
 *  결투 때 왼쪽부터 열리므로 다음에 열릴 명령서(가장 왼쪽 것)를 금테로 앞에 낸다.
 *  빈 칸은 번호 없이 살짝 파인 홈 (2026-12-16 만든 사람: 오른쪽 기둥이 복잡하다. 로마 숫자는 필드 칸 번호와 겹치고, 0/3은 칸만 봐도 안다) */
/** Shuffle: 손 안의 카드를 덱에 넣고 섞어 라이프 1을 잃은 뒤 손을 다시 채운다 (한 턴 한 번, 2026-12-13 전엔 1장을 버렸다). 준비 중에만 누를 수 있다 */
const SHUFFLE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4.5c2.2 0 3.6 1 4.8 3l1.4 2.4c1.2 2 2.6 3 4.8 3H21M3 17h4.5c1.3 0 2.3-.4 3.1-1.1M13.4 8.1C14.2 7.4 15.2 7 16.5 7H21"/><path d="M18.5 4.5 21 7l-2.5 2.5M18.5 13 21 15.5 18.5 18"/></svg>`;
function shuffleBtn(v: GameView): string {
  const p = v.players[ME];
  const ok = canAct() && !p.shuffledThisTurn && p.deckCount + p.handCount > 0;
  const done = p.shuffledThisTurn ? ' (이번 턴에 이미 함)' : '';
  return `<button class="shuf" data-act="shuffle" ${ok ? '' : 'disabled'} aria-label="Shuffle${done}: 손 안의 카드를 덱에 넣고 섞어 라이프 ${RULES.shuffleLife}을 잃은 뒤 다시 뽑는다">${SHUFFLE_ICON}<span>Shuffle</span></button>`;
}

function tacticsHtml(v: GameView, side: Side, extra = ''): string {
  const p = v.players[side];
  const next = p.tactics.findIndex((t) => !!t);
  const slots = p.tactics
    .map((t, i) => {
      const tgt = side === ME && isTarget({ tactic: i }) ? ' target' : '';
      const lk = looking({ kind: 'tactic', side, i }) ? ' looking' : '';
      const attrs = `data-act="tactic" data-side="${side}" data-i="${i}"`;
      if (!t) return `<button class="tac empty${tgt}${lk}" ${attrs} aria-label="${who(side)} 전술 칸 ${i + 1}, 비어 있음"></button>`;
      // 내 것, 또는 정찰 드론으로 공개된 상대 것은 이름이 보인다
      const peek = t.defId ? `<span class="peek">${esc(nameOf(t.defId))}</span>` : '';
      return `<button class="tac back${i === next ? ' next' : ''}${tgt}${lk}" ${attrs} aria-label="${who(side)} 전술 칸 ${i + 1}, 봉인된 명령서${i === next ? ', 다음에 열림' : ''}"><i class="wax"></i>${peek}</button>`;
    })
    .join('');
  const head = `<header><h4>${side === ME ? '내 전술' : '상대 전술'}</h4>${extra}</header>`;
  return `<section class="tz ${side === ME ? 'me' : 'opp'}" title="전투가 시작되기 전에 모두 열린다">${side === ME ? head : ''}<div class="tslots">${slots}</div>${side === ME ? '' : head}</section>`;
}

/** 손 안 카드의 앞면. 날아가는 분신(client/motion.ts)도 같은 얼굴을 쓴다 */
function handFace(c: { defId: string; boost?: number; free?: boolean }, cost: number): string {
  const d = getDef(c.defId);
  const ud = d as UnitDef;
  const bo = c.boost ?? 0;
  const sub = d.kind === 'unit' ? `<span class="bdg">${badges({ atk: ud.atk + bo, def: ud.def, hp: ud.hp + bo }, bo ? ud : undefined)}</span>` : `<span class="skind">${esc(KIND_LABEL[d.kind])}</span>`;
  // 손 안에는 짧은 문구만 (자세한 조건은 눌러서 여는 상세 페이지에).
  // 사출 공장이 찍어낸 비용 0 인형은 '복귀'가 없어 문구도 없다 (2026-12-18 만든 사람)
  const brief = c.free ? '' : (d.short ?? d.text ?? '').replace(/\.$/, '');
  return `<span class="hart${artClass(skin(d.id, c))}"></span><span class="hcost tagc${cost < d.cost ? ' cheap' : ''}">${cost}</span><span class="slip"><i class="pin"></i>${nameStrip(d.name, 'snm')}${brief ? `<span class="sfx">${esc(brief)}</span>` : ''}${sub}</span>`;
}
const cardFace = (id: string) => `<div class="hcard f-${getDef(id).faction} k-${getDef(id).kind}" style="--cw:100px;--r:0deg">${handFace({ defId: id }, getDef(id).cost)}</div>`;

function handHtml(v: GameView): string {
  const hand = v.players[ME].hand ?? [];
  // 카드가 기울어져 양 끝이 조금 삐져나오므로 양옆 8px씩 여유를 둔다
  const W = ui.hw - 16;
  const n = hand.length;
  // 자리가 넉넉하면 8px씩 띄우고, 모자랄 때만 모자란 만큼 겹친다 (손 안 최대 RULES.handCap장)
  const CW = 100;
  const step = n > 1 ? Math.min(CW + 8, (W - CW) / (n - 1)) : 0;
  const start = 8 + (W - (CW + step * (n - 1))) / 2;
  return hand
    .map((c, k) => {
      const d = getDef(c.defId);
      const cost = ui.state ? handCost(ui.state, ME, c) : d.cost;
      // 지금 낼 수 있는 카드는 흰 테두리로 빛난다 (2026-12-03, 덱 고르기 화면과 같은 빛)
      const ok = canAct() && playable(c.uid);
      const dim = (ok ? ' ok' : ' dim') + (v.winner === AI ? ' fallen' : '');
      const sel = ui.selected === c.uid ? ' sel' : '';
      return `<button class="hcard f-${d.faction} k-${d.kind}${dim}${sel}${c.lent ? ' lent' : ''}" data-act="hand" data-uid="${c.uid}" data-def="${c.defId}" style="left:${(start + k * step).toFixed(1)}px;--cw:${CW}px;--r:${((k - (n - 1) / 2) * 0.8).toFixed(1)}deg" aria-label="${esc(d.name)}, 비용 ${cost}${c.lent ? ', 빌린 카드' : ''}">
        ${handFace(c, cost)}${c.lent ? '<i class="lent-tag">빌림</i>' : ''}
      </button>`;
    })
    .join('');
}

function boardHtml(v: GameView): string {
  const mineTurn = canAct();
  const role = v.attacker === ME ? 'atk' : 'dfd';
  const seal = mineTurn
    ? `<button class="seal ready ${role}" data-act="ready"><span>Ready</span></button>`
    : `<button class="seal ready ${role}" disabled><span class="small">${ui.busy ? '진행 중' : '상대<br>차례'}</span></button>`;
  // 기록은 위에서 아래로 쌓인다: 가장 새 줄이 맨 아래 (2026-12-03 만든 사람)
  const recent = ui.log.slice(0, 4).reverse().map((l) => `<li>${esc(l)}</li>`).join('');
  return `<div class="rail left">
      ${ledgerHtml(v, AI)}
      <button class="recent" data-act="log" aria-label="최근 기록, 눌러서 전체 보기"><small>전체 기록 ›</small><ol>${recent}</ol></button>
      ${ledgerHtml(v, ME)}
      ${inspectHtml(v)}
    </div>
    <div class="field">${LANES.map((i) => laneHtml(v, i)).join('')}</div>
    <div class="hand">${handHtml(v)}</div>
    <div class="rail right">
      ${tacticsHtml(v, AI, `<button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>`)}
      <div class="command">
        ${seal}
        <div class="cmdcol">
          <p class="turn"><span>제 <b>${v.turn}</b> 턴 · ${role === 'atk' ? '공격' : '방어'}</span></p>
          ${shuffleBtn(v)}
        </div>
        ${pvpClockHtml()}
        <p class="status err">${esc(ui.err)}</p>
      </div>
      ${tacticsHtml(v, ME)}
    </div>`;
}

/** 결과 창의 시나리오 줄: 이기면 상대의 마지막 말, 처음 깼으면 보상 알림 */
function stageOverHtml(win: boolean): string {
  const st = inStage();
  if (!st) return '';
  if (!win) return `<p class="sc-over">${stageNo(st.n)} ${esc(st.title)}</p>`;
  const foe = heroByChar(st.foe, st.deck);
  const said = [...(st.say ? [[st.foe, st.say.end] as [string, string]] : []), ...(st.after ?? [])];
  const say = said.map(([who, text]) => `<p class="sc-say"><b>${esc(who === st.foe ? foe.name : heroByChar(who).name)}</b> “${esc(text)}”</p>`).join('');
  const got = ui.sc?.first ? `<p class="sc-over">${st.reward.unlock ? `시즌 ${SEASON}의 카드가 열렸습니다. ` : ''}보상이 메시지함에 도착했습니다.</p>` : '';
  return `${say}${got}`;
}
/** 결과 창의 으뜸 단추: 시나리오에서는 다음 단계나 다시 도전 */
function stageOverBtn(win: boolean): string {
  const st = inStage();
  if (!st) return '<button class="btn primary" data-act="again">한 판 더</button>';
  if (!win) return '<button class="btn primary" data-act="again">다시 도전</button>';
  return '<button class="btn primary" data-act="sc-list">지도로</button>';
}
/** 시나리오의 지도 (2027-01-01 만든 사람: '튜토리얼 같은 시작 팝업 싫어. 더 이미지적으로... 지도나 맵이 표현된다거나').
 *  단계는 차례로 열린다. 깬 단계는 다시 둘 수 있다 (보상은 처음 한 번) */
/** 지도에서 단계로 당겨 들어가는 동안의 타이머 (그동안 다른 단계를 눌러도 받지 않는다) */
let diving = 0;
function mapHtml(): string {
  const sc = scNow();
  const done = clearedStages(sc.season);
  const next = nextStage(sc.season);
  const nodes = sc.stages
    .map((st, k) => {
      const ok = done.includes(st.n);
      const open = ok || st.n === next;
      const foe = heroByChar(st.foe, st.deck);
      const at = MAP_AT[k] ?? MAP_AT[MAP_AT.length - 1];
      const state = ok ? '완료' : open ? '도전할 단계' : '잠김';
      const last = k === sc.stages.length - 1;
      return `<button class="mp-node f-${st.deck}${ok ? ' done' : ''}${open ? '' : ' locked'}${st.n === next ? ' now' : ''}${last ? ' last' : ''}" data-act="sc-stage" data-i="${st.n}" style="left:${at[0]}px;top:${at[1]}px"${open ? '' : ' disabled'} aria-label="${stageNo(st.n)} ${esc(st.title)}, 상대 ${esc(foe.name)}, ${state}">
        <span class="mp-face${artClass(foe.art)}"></span>${ok ? '<i class="mp-ok" aria-hidden="true">✓</i>' : ''}
        <span class="mp-tag"><i>${stageNo(st.n)}</i>${open ? `<b>${esc(st.title)}</b>` : ''}</span>
      </button>`;
    })
    .join('');
  // 움직임: 지도는 늘 움직인다 (scmap.ts mapLive: 천천히 도는 별, 흐르는 성운과 안개, 천천히 떨어지는 별, 길을 따라가는 빛).
  // 들어설 때 밝은 길이 그어진다. 시즌을 다 깨면 떨어지는 별이 그치고(처음 돌아온 길에는 별들이 다시 떠오른다)
  const calm = next === null;
  const draw = ui.mapFx === '';
  ui.mapFx = 'drawn';
  const rise = calm && ui.mapRise;
  return `<div class="select scmap${calm ? ' calm' : ''}${draw ? ' enter' : ''}">
    <div class="mp-stage">${mapLive(next ?? sc.stages.length + 1, { draw, calm, rise })}<div class="mp-nodes">${nodes}</div></div>
    <button class="hm-back" data-act="home" aria-label="첫 화면으로">${HM_ICON.back}<span>첫 화면</span></button>
    <button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>
    <header class="mp-head"><h2>시즌 ${sc.season} <span>${esc(sc.name)}</span></h2><p>${esc(sc.story ?? '')}</p></header>
    ${calm && sc.ending ? `<button class="mp-end" data-act="sc-end">${esc(sc.ending.title)} <small>맺는 장면 다시 보기</small></button>` : ''}
    ${ui.err && !ui.overlay ? `<p class="hm-note" role="status">${esc(ui.err)}</p>` : ''}
  </div>`;
}
/** 단계의 장면 (만든 사람: '아주 일부의 연출은 라이트 노벨 같다거나'): 상대가 크게 서서 한마디 건넨다.
 *  오른쪽에는 상대가 꺼내 든 새 카드와 내가 빌려 쥘 카드. 크기는 두 단계뿐이다: 인물 카드(큰 것 · 곁의 것)와 작은 카드 한 가지
 *  (2027-01-01 만든 사람: '프로필 카드랑 새 카드, 빌린 카드가 너무 애매한 위계로 점점 작아지게 돼 있어서 산만해 보여. 새 카드랑 빌린 카드랑
 *  사이즈 맞춰서 조금 작게 … 받은 보상은 표시하지 말자. 그냥 깨고 나면 보상은 받는 걸로') */
function sceneHtml(): string {
  // 맺는 장면: 마지막 단계의 상대가 서고, 단계의 대사 대신 맺는 말이 이어진다 (새 카드 · 빌린 카드 · Play가 없다)
  const end = ui.scEnd ? scNow().ending : undefined;
  const st = (end ? scNow().stages[scNow().stages.length - 1] : stageOf(ui.scView)) ?? scNow().stages[0];
  const foe = heroByChar(st.foe, st.deck);
  const tile = (id: string, act: string, cls = '', k = 0, pressed: boolean | null = null) =>
    `<button class="sn-card${cls}" data-act="${act}" data-id="${id}" style="--k:${k}" aria-label="${esc(nameOf(id))}"${pressed === null ? '' : ` aria-pressed="${pressed}"`}>${cardFace(id)}</button>`;
  const shows = st.shows.map((id, k) => tile(id, 'sc-zoom', '', k - (st.shows.length - 1) / 2)).join('');
  const opts = lendOptions();
  const pick = lendPick();
  const lend = opts.length ? `<section class="sn-sec sn-lend"><h4>빌린 카드 <small>한 장을 손에 쥐고 시작합니다</small></h4><div class="sn-cards">${opts.map((id) => tile(id, 'sc-lend', ` pick${pick === id ? ' on' : ''}`, 0, pick === id)).join('')}</div></section>` : '';
  // 인물들이 주고받는 말을 눌러 넘긴다 (마지막은 상대가 건네는 말). 말은 한 글자씩 찍히고, 같은 말을 다시 그릴 때(빌린 카드를 고를 때)는 다 찍힌 채로
  const lines = end ? end.talk : sceneLines(st);
  const at = Math.max(0, Math.min(ui.scLine, lines.length - 1));
  const [who, line] = lines[at] ?? [st.foe, ''];
  const enter = ui.scTold === '';
  const told = `${end ? 'end' : st.n}:${at}`;
  const fresh = ui.scTold !== told;
  ui.scTold = told;
  const speaker = heroByChar(who, st.deck);
  // 곁에 선 인물: 지금까지 말한 다른 인물 가운데 마지막 (아직 없으면 처음 나올 인물)
  const side = [...lines.slice(0, at + 1)].reverse().find((l) => l[0] !== st.foe)?.[0] ?? lines.find((l) => l[0] !== st.foe)?.[0];
  const before = at > 0 ? lines[at - 1][0] : '';
  // 말하는 인물은 밝게, 듣는 인물은 어둡게. 말하는 이가 바뀔 때만 밝기가 움직인다
  const lit = (id: string): string => (id === who ? ` on${fresh && before && before !== id ? ' turn' : ''}` : ` off${fresh && before === id ? ' turn' : ''}`);
  const typed = [...line].map((ch, k) => (ch === ' ' ? ' ' : `<i style="animation-delay:${k * 34}ms">${esc(ch)}</i>`)).join('');
  const last = at >= lines.length - 1;
  const spot = MAP_AT[st.n - 1] ?? MAP_AT[0];
  return `<div class="select scene f-${st.deck}${enter ? ' enter' : ''}${end ? ' ending' : ''}" style="--zx:${spot[0] + 160}px;--zy:${spot[1] + 90}px">
    <div class="mp-stage">${mapSvg(nextStage(SEASON) ?? scNow().stages.length + 1, 'sn', { calm: !!end })}</div>
    <i class="sn-veil"></i>
    <div class="sn-fx fx-${end ? 'end' : st.n}" aria-hidden="true">${sceneFx(end ? 0 : st.n)}</div>
    <button class="hm-back" data-act="scenario" aria-label="지도로">${HM_ICON.back}<span>지도</span></button>
    <button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>
    ${side ? `<div class="sn-char sn-char2${artClass(heroByChar(side).art)}${lit(side)}" role="img" aria-label="${esc(heroByChar(side).name)}" data-act="sc-next" data-fit></div>` : ''}
    <div class="sn-char${artClass(foe.art)}${lit(st.foe)}" role="img" aria-label="${esc(foe.name)}" data-act="sc-next" data-fit></div>
    <div class="sn-talk${fresh ? ' typing' : ''}${last ? ' last' : ''}" data-act="sc-next" aria-live="polite" data-fit>
      <b class="sn-name">${esc(speaker.name)}<small>${esc(deckName(characterById(who)?.deck ?? st.deck))}</small></b>
      <p class="sn-line" aria-label="${esc(line)}">${typed}</p>
      ${lines.length > 1 ? `<i class="sn-step" aria-hidden="true">${at + 1} / ${lines.length}</i>` : ''}
    </div>
    ${end
      ? `<div class="sn-side" data-fit><header class="sn-head"><i>맺음</i><h2>${esc(end.title)}</h2></header><p class="sn-endnote">시즌 ${SEASON}의 카드가 열렸습니다.</p></div>
    <div class="sn-go" data-fit><button class="btn primary" data-act="sc-list">완료</button></div>`
      : `<div class="sn-side" data-fit>
      <header class="sn-head"><i>${stageNo(st.n)}</i><h2>${esc(st.title)}</h2></header>
      ${st.shows.length ? `<section class="sn-sec"><h4>${esc(foe.name)}의 새 카드</h4><div class="sn-cards">${shows}</div></section>` : ''}
      ${lend}
    </div>
    <div class="sn-go" data-fit><span class="sn-deck">${ui.pick === 'random' ? '무작위로 뽑은 덱' : '내 덱'} · ${esc(myDeckLabel(stageDeck()))}</span><button class="seal en sn-play" data-act="sc-go" aria-label="이 단계에 도전"><span>Play</span></button></div>`}
  </div>`;
}
/** 장면의 말: 인물들이 주고받는 말에 이어 상대가 건네는 말 [인물 id, 말] */
function sceneLines(st: Stage): [string, string][] {
  return [...(st.talk ?? []), ...(st.say ? [[st.foe, st.say.start] as [string, string]] : [])];
}
/** 지금 장면에서 넘길 말의 수 (맺는 장면이면 맺는 말) */
function sceneCount(): number {
  if (ui.scEnd) return scNow().ending?.talk.length ?? 1;
  const st = stageOf(ui.scView);
  return st ? sceneLines(st).length : 1;
}
/** 장면에서 누른 카드를 크게 (카드 상세는 다른 곳과 같은 종이 창) */
/** 카드 한 장을 크게: 그림, 이름과 비용, 종류, 수치, 효과 (장면의 새 카드, 재료 상점의 진열된 카드) */
const zoomBody = (d: CardDef): string => `<div class="dzoom">
      <div class="iplate f-${d.faction}"><div class="iart${artClass(d.id)}"></div></div>
      <div class="dzinfo">
        <div class="dzhead"><h3 class="dzname">${esc(d.name)}</h3><span class="istamp" title="비용">${d.cost}</span></div>
        ${kindHtml(d)}
        ${d.kind === 'unit' ? statsLine(d) : burstLine(d)}
        <hr class="dzrule">${effectHtml(d)}
        ${shatterHtml(d)}
      </div>
    </div>`;
function sceneZoomSheet(sheet: (title: string, body: string, foot?: string) => string): string {
  const d = getDef(ui.scZoom ?? scNow().stages[0].shows[0]);
  return sheet(d.name, zoomBody(d));
}

/** 재료 상점 (2027-01-02, client/shop.ts): 은화로 카드를 사는 곳. 재료(세력)마다 한 칸의 진열장에 살 수 있는 카드가 모두 놓여 있다.
 *  카드를 누르면 크게 보는 창이 뜨고 거기서 산다. 한 줄에 여덟 장이 들어가게 카드의 너비를 화면 너비에서 셈한다.
 *  칸마다 스무 장 안팎(세 줄)이라 진열장을 위아래로 밀어 본다: 두 줄과 셋째 줄의 머리가 보이게 카드 너비는 92까지 */
function shopScreenHtml(): string {
  if (!SHOP_TABS.some((t) => t.id === ui.shopTab)) ui.shopTab = DECKS.some((d) => d.id === ui.myDeck) ? ui.myDeck : DECKS[0].id;
  // 화면 가장자리 28 × 2, 진열장 안쪽 12 × 2, 카드 사이 12 × 7 (간격의 눈금)
  const cw = Math.max(60, Math.min(92, Math.floor((ui.tw - 56 - 24 - 7 * 12) / 8)));
  const top = `<button class="hm-back" data-act="home" aria-label="첫 화면으로">${HM_ICON.back}<span>첫 화면</span></button>
    <button class="menubtn" data-act="menu" aria-label="설정과 규칙" title="설정">${GEAR}</button>
    ${purseHtml()}`;
  return shopHtml({ tab: ui.shopTab, cw, face: cardFace, top, note: ui.err && !ui.overlay ? ui.err : '' });
}
/** 진열된 카드를 크게 보는 창: 아래 줄에 가진 장 수와 값, 「사기」 (살 수 없으면 그 까닭) */
function shopSheet(sheet: (title: string, body: string, foot?: string) => string): string {
  const it = ui.shopPick ? shopItem(ui.shopPick) : null;
  if (!it) return '';
  return sheet(it.def.name, zoomBody(it.def), shopFoot(it));
}

function overlayHtml(v: GameView | null): string {
  // 닫기는 어디서나 오른쪽 위 동그란 × 하나 (2026-12-04 만든 사람: 닫기 표현을 전수조사해 통일). 아래 단추 줄에는 행동만
  const sheet = (title: string, body: string, foot = '', closable = true, top = '') =>
    `<div class="ov"><div class="sheet" role="dialog" aria-label="${esc(title)}">${closable ? CLOSE_X('close') : ''}<h2>${esc(title)}</h2>${ORN}<div class="sbody">${body}</div>${foot ? `<div class="sfoot">${foot}</div>` : ''}</div>${top}</div>`;
  if (ui.overlay === 'rules') {
    // 2026-12-18 만든 사람: '규칙을 거의 제대로 이해하지 못할 것' → 최신 규칙으로, 처음 하는 사람이 읽는 순서대로 다시 썼다 (게임 안 안내 글이라 합니다체)
    const sec = (title: string, body: string) => `<section class="rsec"><h3>${title}</h3>${body}</section>`;
    return sheet(
      '게임 규칙',
      `<div class="rules">
      <p class="rtut"><button class="btn" data-act="tut-list">튜토리얼로 배우기</button></p>
      ${sec('승리 조건', `<p>상대의 라이프 <b>${RULES.startLife}</b>을 0으로 만들면 이깁니다.</p>`)}
      ${sec('화면 보기', `<ul>
        <li>가운데 4개의 <b>필드</b>가 있습니다. 상대는 위를, 나는 아래를 씁니다. 마주 본 필드 사이에 <b>땅</b>이 있습니다.</li>
        <li>오른쪽에는 ${RULES.tactics}개의 <b>전술 필드</b>가 있습니다.</li>
        <li>카드나 필드를 누르면 자세한 설명이 나옵니다.</li>
      </ul>`)}
      ${sec('한 턴의 흐름', `<ol>
        <li>주사위로 먼저 공격할 쪽을 정합니다. 그 뒤로는 턴마다 <b>공격</b>과 <b>방어</b>가 바뀝니다.</li>
        <li>턴이 시작되면 카드를 1장 뽑습니다. 첫 턴에는 ${RULES.startHand}장을 들고 시작합니다.</li>
        <li><b>공격하는 쪽이 먼저</b> 카드를 놓고 Ready를 누릅니다.</li>
        <li><b>방어하는 쪽</b>은 상대가 놓은 유닛을 보고 카드를 놓은 뒤 Ready를 누릅니다.</li>
        <li><b>전투</b>가 저절로 벌어지고, 끝나면 다음 턴으로 넘어갑니다.</li>
      </ol>`)}
      ${sec('코스트', `<ul>
        <li>카드 왼쪽 위의 숫자는 <b>비용</b>입니다. 코스트 한도 내에서 비용을 지불해 카드를 냅니다.</li>
        <li>${RULES.income === 'ramp' ? `코스트는 1에서 시작하며, 양쪽이 한 번씩 공격할 때마다 1씩 늘고, 최대 ${RULES.rampCap}가 됩니다.` : `매 턴 코스트 ${RULES.baseIncome}에 점거한 땅 수를 더해 받습니다 (최대 ${RULES.soulCap}).`}</li>
        <li>코스트는 턴마다 가득 찹니다. 쓰지 않은 코스트는 버려집니다.</li>
      </ul>`)}
      ${sec('카드 종류', `<ul>
        <li><b>유닛</b> 필드에 놓습니다. 공격·방어·체력 수치를 가집니다.</li>
        <li><b>전술</b> 전술 필드에 놓습니다. 전투가 시작될 때 공개되어 효과를 냅니다. 공격하는 쪽 카드가 먼저 열립니다.</li>
        <li><b>강화</b> 유닛에 붙여 사용합니다. 유닛당 1개의 강화만 붙일 수 있으며, 일부 카드는 상대 유닛에 쓸 수 있습니다.</li>
        <li><b>건축</b> 내가 점거한 땅에 세우는 카드입니다.</li>
      </ul>`)}
      ${sec('전투', `<ul>
        <li><b>싸우는 순서</b><ol>
          <li>마주 보는 유닛끼리 싸웁니다.</li>
          <li>마주 보는 유닛이 없으면 상대의 가장 왼쪽 유닛과 싸웁니다.</li>
          <li>왼쪽부터 결투가 벌어집니다.</li>
        </ol></li>
        <li><b>결투</b> 공격하는 쪽이 먼저 치고 방어하는 쪽이 반격합니다. 동전을 ${RULES.coins}개씩 던져서 앞면이 나온 수만큼 번갈아 칩니다.</li>
        <li><b>피해</b> 내 공격력에서 상대 방어력을 차감한 만큼 상대 체력을 깎습니다.</li>
        <li><b>라이프 공격</b> 공격 턴에 상대 필드가 비어 있으면, 유닛이 상대 라이프를 공격력만큼 깎습니다.</li>
      </ul>`)}
      ${sec('땅과 건축', `<ul>
        <li>유닛을 필드에 놓고 버티면 다음 턴부터 땅을 <b>점거</b>합니다. 먼저 점거된 땅을 뺏으려면 점거 중인 유닛을 쓰러뜨려야 합니다.</li>
        <li>점거한 턴 수에 따라 <b>건축물</b>을 세울 수 있습니다. 건축물은 땅을 빼앗겨도 계속 효과를 냅니다.</li>
      </ul>`)}
      ${sec('손과 덱', `<ul>
        <li><b>손</b>에는 카드를 ${RULES.handCap}장까지 들 수 있습니다. 손이 가득 찼을 때 효과로 생긴 카드는 덱 맨 위로 갑니다.</li>
        <li><b>셔플</b> 손 안의 카드를 덱으로 돌려보내고, 새로 ${RULES.shuffleRefill}장을 뽑습니다. 라이프를 ${RULES.shuffleLife} 소모합니다.</li>
        <li>덱이 다 떨어지면 턴이 시작할 때마다 라이프를 ${RULES.fatigueDamage}씩 잃습니다.</li>
      </ul>`)}
      ${sec('덱 짜기', `<ul>
        <li>첫 화면의 출전 덱을 누르면 덱 보관함이 열립니다. 기본 덱을 복사해 내 덱을 만들고, 가진 카드로 장 수를 바꿀 수 있습니다.</li>
        <li>덱은 ${DECK_SIZE}장입니다. 같은 카드는 커먼 ${RARITY_LIMIT.C}장, 언커먼 ${RARITY_LIMIT.UC}장, 레어 ${RARITY_LIMIT.R}장, 유니크 ${RARITY_LIMIT.U}장까지 넣습니다.</li>
        <li>덱의 위력(Pow)은 ${DECK_POINT_CAP}점을 넘을 수 없습니다. 카드마다 커먼 2점, 언커먼 3점, 레어 4점, 유니크 5점입니다.</li>
        <li>내 덱은 모두 합쳐 ${MAX_MY_DECKS}개까지 둡니다.</li>
        <li>출전 덱을 <b>무작위</b>로 두면 판마다 네 세력 가운데 하나가 뽑힙니다. 세력마다 쓸 덱은 덱 보관함의 무작위에서 고릅니다.</li>
      </ul>`)}
      ${sec('카드 얻기', `<ul>
        <li><b>재료 상점</b> 은화로 커먼, 언커먼, 레어를 삽니다. 사는 장 수에는 제한이 없습니다.</li>
        <li><b>연금술 가속기</b> 정수 ${DRAW_COST}으로 카드 한 장을 뽑습니다. 가진 카드를 재료로 넣으면 나올 카드가 좁혀지고, 같은 등급 세 장을 넣으면 한 등급 위가 나옵니다. 유니크는 이렇게 만듭니다.</li>
        <li>시즌의 카드는 그 시즌의 시나리오를 완료하면 열립니다.</li>
      </ul>`)}
      </div>`,
    );
  }
  if (ui.overlay === 'menu') {
    const speed = SPEEDS.map((n) => `<button class="opt${ui.speed === n ? ' on' : ''}" data-act="speed-set" data-n="${n}" aria-pressed="${ui.speed === n}">×${n}</button>`).join('');
    return sheet(
      '설정',
      `<div class="menu-grid">
        <section><h3>재생 속도</h3><div class="opts">${speed}</div></section>
        <section><h3>소리 · 화면</h3><div class="opts"><button class="opt${soundOn() ? ' on' : ''}" data-act="sound" aria-pressed="${soundOn()}">${soundOn() ? '켜짐' : '꺼짐'}</button>${canFullscreen() ? `<button class="opt" data-act="full">${document.fullscreenElement ? '창으로 보기' : '전체 화면'}</button>` : ''}</div></section>
        ${errNotes().length ? `<section><h3>오류 기록</h3><div class="opts"><button class="opt" data-act="err-copy">${errNotes().length}개 복사</button></div>${errMsg ? `<p class="fine">${esc(errMsg)}</p>` : ''}</section>` : ''}
      </div>${buildLine()}`,
      `<button class="btn" data-act="rules">규칙</button>${ui.screen === 'game' ? `<button class="btn" data-act="menu-select">${ui.mode === 'pvp' && ui.state?.phase === 'prep' ? '기권하고 나가기' : '첫 화면으로'}</button>` : ''}`,
    );
  }
  if (ui.overlay === 'mail') {
    // 메시지 (2026-12-20 만든 사람: 시스템 메시지가 오는 메일함. 처음엔 '전령'이라 했다). 퀘스트는 여기서 수락하거나 거절한다
    const list = mails()
      .map((m) => {
        let act = `<span class="ml-d">${esc(m.date)}</span>`;
        if (m.prize) act = isGot(m.id) ? '<span class="ml-got">받음</span>' : `<button class="btn primary" data-act="mail-get" data-id="${m.id}">받기</button>`;
        if (m.quest) {
          const st = questState(m.quest.id);
          const id = m.quest.id;
          act =
            st === 'new'
              ? `<span class="ml-qa"><button class="btn" data-act="q-decline" data-id="${id}">거절</button><button class="btn primary" data-act="q-accept" data-id="${id}">수락</button></span>`
              : `<span class="ml-got">${{ declined: '거절함', cancelled: '취소함', active: '수락함', finished: '완료' }[st]}</span>`;
        }
        const npc = m.quest ? heroByChar(m.quest.npc) : null;
        // NPC의 의뢰는 그 NPC의 배지, 시스템 메시지는 편지 봉투 배지 (둘 다 같은 테)
        const ic = npc ? `<span class="ml-ic ml-npc${artClass(npc.art)}" title="${esc(npc.name)}"></span>` : `<span class="ml-ic ml-npc ml-sys${m.important ? ' important' : ''}" title="${m.important ? '중요한 공지' : '시스템 메시지'}">${HM_ICON.mail}</span>`;
        return `<li class="${ui.mailNew.includes(m.id) ? 'unread' : ''}">${ic}<span class="ml-tx"><b>${esc(m.title)}</b>${m.quest && npc ? `${m.quest.guide ? `<small class="ml-guide">${esc(m.quest.guide)}</small>` : ''}<small>${esc(npc.name)}의 제안 · 보상 ${prizeHtml(m.quest.prize)}</small>` : m.body ? `<small>${esc(m.body)}</small>` : m.prize ? `<small>보상 ${prizeHtml(m.prize)}</small>` : ''}</span>${act}</li>`;
      })
      .join('');
    const left = mails().some((m) => m.prize && !isGot(m.id));
    return sheet('메시지', `${ui.mailMsg ? `<p class="rwmsg">${esc(ui.mailMsg)}</p>` : ''}<ul class="mailbox">${list}</ul>`, left ? '<button class="btn" data-act="mail-all">모두 받기</button>' : '', true, purseHtml(' ovw'));
  }
  if (ui.overlay === 'face') return sheet('내 기록', recordsBody());
  if (ui.overlay === 'name') {
    return sheet('이름', `<div class="nm-row"><input id="nm-in" class="nm-in" type="text" maxlength="10" value="${esc(myName())}" aria-label="이름" autocomplete="off" spellcheck="false"></div><p class="fine">10글자까지 씁니다. 이 기기에만 저장됩니다.</p>`, '<button class="btn primary" data-act="name-save">저장</button>');
  }
  if (ui.overlay === 'shop') return shopSheet(sheet);
  if (ui.overlay === 'deck') return deckViewHtml();
  if (ui.overlay === 'sczoom') return sceneZoomSheet(sheet);
  if (ui.overlay === 'tut') {
    const done = tutDone();
    // 레슨마다 처음 마치면 받는 카드 (2026-12-19)
    const items = LESSONS.map(
      (L, i) =>
        `<li><button class="tles${done.includes(L.id) ? ' done' : ''}" data-act="tut-start" data-i="${i}"><span class="tno">${L.free ? '★' : i + 1}</span><span class="ttx"><b>${esc(L.title)}</b>${L.desc ? `<small>${esc(L.desc)}</small>` : ''}${L.reward ? `<small class="trew${L.reward.card ? ' card' : ''}">보상 ${prizeHtml(L.reward)}</small>` : ''}</span><span class="tok" aria-label="${done.includes(L.id) ? '마침' : ''}">${done.includes(L.id) ? '✓' : ''}</span></button></li>`,
    ).join('');
    return sheet('튜토리얼', `<p class="fine">이리스가 당신을 위해 일일 튜터를 맡는다.</p><ol class="tlist">${items}</ol>`);
  }
  // 뽑기는 종이 창이 아니라 제 무대 (client/drawfx.ts, 2026-12-26)
  if (ui.overlay === 'draw') return '';
  if (ui.overlay === 'play') return sheet(`Play · 내 덱 {${myDeckLabel(ui.pick)}}`, playSheetBody());
  if (ui.overlay === 'code') {
    // Battle: 방장이 숫자 4글자 코드로 방을 만들어 따로 알려 주고, 친구는 그 코드로 입장한다
    // (만든 사람 2026-12-04: 둘 다 앱을 미리 켜고 기다린다. 링크는 없어도 된다)
    // 2026-12-13 만든 사람: 가로 화면에서 휴대폰 숫자 키보드가 제대로 안 떠 세로로 돌려야 했다.
    // 키보드가 올라오면 보이는 화면이 줄어 탁자를 다시 그리고, 그때 입력 칸이 새로 생겨 키보드가 닫힌다 → 게임 안 숫자 패드로 넣는다
    // 방 만들기 코드는 자동으로 정한 숫자 4글자만 (2026-12-13 만든 사람: 직접 넣지 못하게). 숫자 패드는 들어가기 칸만 채운다
    // 2026-12-13 만든 사람: 두 줄(1~5 / 6~9·지우기), 한 칸은 더 작게. 0은 없다 → 방 코드도 1~9로만 만든다
    const key = (k: string) => `<button class="kpk" data-act="kp" data-k="${k}">${k}</button>`;
    const keys =
      [...'123456789'].map(key).join('') +
      `<button class="kpk del" data-act="kp" data-k="del" aria-label="지우기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-6-6z M12 9.5l5 5 M17 9.5l-5 5"/></svg></button>`;
    return sheet(
      `Battle · 내 덱 {${myDeckLabel(ui.pick)}}`,
      `<div class="bsheet">
        <section class="bhost"><h3>방 만들기</h3><div class="codein hostin show" aria-label="만들 방의 코드 · ${esc(ui.hostCode)}">${esc(ui.hostCode)}</div><div class="bbtn"><button class="btn primary" data-act="battle-host">생성</button></div></section>
        <section class="bjoin"><h3>들어가기</h3><div class="codein joinin on" aria-label="들어갈 방의 코드 (숫자 4글자)${ui.code ? ` · ${esc(ui.code)}` : ''}">${ui.code ? esc(ui.code) : '<span class="ph">····</span>'}</div>
        <div class="bbtn"><button class="btn primary" data-act="code-go">입장</button></div><div class="kpad" role="group" aria-label="숫자 패드">${keys}</div></section>
      </div>${ui.codeMsg ? `<p class="cnote warn" role="status">${esc(ui.codeMsg)}</p>` : ''}`,
    );
  }
  if (ui.overlay === 'log') {
    return sheet('전투 기록', `<ol class="log">${ui.log.slice(0, 120).reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ol>`);
  }
  if (ui.overlay === 'dice' && ui.dice) {
    // 2026-12-18 만든 사람: '네모 칸에 숫자가 뜨는 것 같아 주사위 같지도 않고, 상대와 같이 굴려 비교한다는 느낌도 없다'
    // → 눈이 찍힌 주사위 둘이 양쪽에서 함께 굴러 멈추고, 가운데에서 맞대어 큰 쪽이 먼저 공격한다
    const d = ui.dice;
    // 엔진은 좌석 순서로 준다: 친구 대전의 입장자(ME = 1)에게는 뒤집어 '나·상대' 순서로 (2026-12-18 외부 리뷰 MAT-03)
    const r = [d.rolls[d.idx][ME], d.rolls[d.idx][AI]];
    const rolling = d.rolling;
    const last = d.idx === d.rolls.length - 1;
    const tie = !rolling && !last;
    const win = !rolling && last ? d.attacker : null;
    const st = ui.state;
    // 시나리오 판에는 무작위 보너스 카드가 없다. 빌린 카드가 있으면 그것을 알린다
    const lentId = st?.players[ME].hand.find((c) => c.lent)?.defId ?? null;
    const bonus = !st || rolling || !last ? '' : st.players[ME].bonus ? `<p class="fine dice-msg">보너스: 내 덱에 <b>${esc(nameOf(st.players[ME].bonus))}</b> 1장이 섞였습니다. 상대 보너스는 비공개입니다.</p>` : lentId ? `<p class="fine dice-msg">빌린 카드 <b>${esc(nameOf(lentId))}</b> 1장을 손에 쥐고 시작합니다.</p>` : '';
    const res = rolling
      ? '<p class="dice-msg">두 주사위를 함께 굴립니다…</p>'
      : tie
        ? `<p class="dice-msg"><b>${r[0]} 대 ${r[1]}</b> · 같은 눈이 나와 다시 굴립니다.</p>`
        : `<p class="dice-msg"><b>${r[0]} 대 ${r[1]}</b> · ${d.attacker === ME ? '내가' : '상대가'} 먼저 공격합니다.</p>`;
    // 2026-12-20 만든 사람: VS 기호와 '나' · '상대'는 필요 없다. 왼쪽이 내 주사위, 결과 줄이 '내가 · 상대가'를 말한다
    const die = (n: number, side: Side) =>
      `<div class="die${rolling ? ' rolling' : ''}${win === side ? ' win' : win !== null ? ' lose' : ''}${side === ME ? ' me' : ' op'}" aria-label="${side === ME ? '나' : '상대'} ${n}">${die3(n)}</div>`;
    return sheet(
      '전투 시작',
      `<div class="dice">${die(r[0], ME)}${die(r[1], AI)}</div>${res}${bonus}`,
      `<button class="btn primary" data-act="dice-go" ${rolling || !last ? 'disabled' : ''}>시작</button>`,
      // 닫기(×)는 없다: 닫으면 판이 0턴에 멈췄다 (2026-12-18 외부 리뷰 MAT-01). '시작'만 판을 연다
      false,
    );
  }
  if (ui.overlay === 'shuffle' && v) {
    // 2026-12-18 만든 사람: 문구 한 줄과 Shuffle 단추만 있는 작은 창으로 (전에는 제목·자세한 설명·남은 덱 수가 있는 큰 창). 단추는 게임 화면처럼 영어
    return `<div class="ov"><div class="sheet confirm" role="dialog" aria-label="셔플">${CLOSE_X('close')}<p class="cmsg">라이프를 ${RULES.shuffleLife} 소모합니다. 셔플하겠습니까?</p><div class="sfoot"><button class="btn primary" data-act="shuffle-go">Shuffle</button></div></div></div>`;
  }
  if (ui.overlay === 'discard' && v) {
    const p = v.players[ui.discardSide];
    const count = new Map<string, number>();
    for (const id of p.discard) count.set(id, (count.get(id) ?? 0) + 1);
    const list = [...count.entries()]
      .map(([id, n]) => `<li><button class="dl${artClass(id)} f-${getDef(id).faction}" data-act="zoom" data-id="${id}" aria-label="${esc(nameOf(id))} 살펴보기"></button><span><b>${esc(nameOf(id))}</b>${n > 1 ? ` ×${n}` : ''}<br><small>${esc(kindLine(getDef(id)))}</small></span></li>`)
      .join('');
    return sheet(`${who(ui.discardSide)}의 매립지 · ${p.discardCount}장`, `<p class="fine">죽거나 사용된 카드가 가는 곳.${RULES.shuffleLife ? '' : ' 셔플의 대가로 버린 카드도 여기로 온다.'}</p>${list ? `<ul class="dump-list">${list}</ul>` : '<p>아직 비어 있다.</p>'}`);
  }
  if (ui.overlay === 'over' && v && ui.mode === 'pvp') return pvpOverHtml(v);
  if (ui.overlay === 'over' && v) {
    const win = v.winner === ME;
    // 제목 없이 큰 '승리'/'패배' 한 번만
    return `<div class="ov ${win ? 'won' : 'lost'}"><div class="sheet over" role="dialog" aria-label="${win ? '승리' : '패배'}">
      <p class="result ${win ? 'win' : 'lose'}">${win ? '승리' : '패배'}</p>${ORN}
      <div class="sbody"><p class="rline">${v.turn}턴 · 내 라이프 ${Math.max(0, v.players[ME].life)} · 상대 라이프 ${Math.max(0, v.players[AI].life)}</p>${ui.prize ? `<p class="rprize">${coin('silver', `은화 +${ui.prize.silver}`)}${ui.prize.essence ? coin('ess', `정수 +${ui.prize.essence}`) : ''}${ui.prize.firstWin ? '<small>오늘 첫 승 포함</small>' : ''}</p>` : ''}${stageOverHtml(win)}</div>
      <div class="sfoot"><button class="btn" data-act="log">기록</button><button class="btn" data-act="menu-select">첫 화면</button>${stageOverBtn(win)}</div></div>${ui.prize ? purseHtml(' ovw') : ''}<i class="ov-light"></i></div>`;
  }
  return '';
}

// ── 효과 ──
function anchor(sel: string): { x: number; y: number } | null {
  const t = document.getElementById('table');
  const el = t?.querySelector(sel);
  if (!t || !el) return null;
  const tr = t.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: (r.left - tr.left + r.width / 2) / ui.scale, y: (r.top - tr.top + r.height / 2) / ui.scale };
}
const unitSel = (r: UnitRef) => `[data-act="slot"][data-side="${r.side}"][data-slot="${r.slot}"]`;
const landSel = (i: number) => `[data-act="land"][data-i="${i}"]`;
const tacSel = (side: Side, i: number) => `[data-act="tactic"][data-side="${side}"][data-i="${i}"]`;

function pop(sel: string, text: string, cls: string): void {
  if (stageIsOpen()) return;
  const p = anchor(sel);
  const fx = document.getElementById('fx');
  if (!p || !fx) return;
  const el = document.createElement('div');
  el.className = `pop ${cls}`;
  el.textContent = text;
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  el.style.animationDuration = `${1100 / pace()}ms`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), 1100 / pace() + 50);
}

/** 필드 연출 (2026-12-03 만든 사람: 전투 전에 열리는 전술의 피해·쓰러짐이 아무 연출 없이 지나갔다).
 *  결투 무대 밖의 사건만. 보드는 사건마다 다시 그려지므로 연출은 #fx 층에 따로 그린다 */
function fxBox(sel: string): { x: number; y: number; w: number; h: number } | null {
  const t = document.getElementById('table');
  const el = t?.querySelector(sel);
  if (!t || !el) return null;
  const tr = t.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: (r.left - tr.left) / ui.scale, y: (r.top - tr.top) / ui.scale, w: r.width / ui.scale, h: r.height / ui.scale };
}
function fxPut(el: HTMLElement, b: { x: number; y: number; w: number; h: number }, ms: number): void {
  const fx = document.getElementById('fx');
  if (!fx) return;
  Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, animationDuration: `${ms / pace()}ms` });
  // 안쪽 조각의 애니메이션도 빠르기를 따르게 (calc(… * var(--k)))
  el.style.setProperty('--k', String(1 / pace()));
  fx.appendChild(el);
  setTimeout(() => el.remove(), ms / pace() + 60);
}
/** 피해: 칸이 붉게 번쩍이며 흔들린다 */
function fieldHit(r: UnitRef, dmg: number): void {
  if (stageIsOpen()) return;
  const b = fxBox(unitSel(r));
  if (!b) return;
  const el = document.createElement('div');
  el.className = dmg > 0 ? 'fhit' : 'fhit block';
  fxPut(el, b, 520);
}
/** 별이 떨어진다 (유성우 · 이리듐 공룡의 운석): 그 유닛 위로 빛줄기 하나가 비스듬히 꽂힌다 */
function fieldMeteor(r: UnitRef): void {
  if (stageIsOpen()) return;
  const b = fxBox(unitSel(r));
  if (!b) return;
  const el = document.createElement('div');
  el.className = 'fmeteor';
  el.innerHTML = '<i></i>';
  fxPut(el, b, 420);
}
/** 쓰러짐: 그리기 전의 카드를 떼어 와 잿빛으로 바래며 떨어뜨린다 */
function fieldDeath(r: UnitRef): void {
  if (stageIsOpen()) return;
  const src = document.querySelector(`#table ${unitSel(r)}`);
  const b = fxBox(unitSel(r));
  if (!src || !b) return;
  const el = document.createElement('div');
  el.className = 'fdeath';
  const card = src.cloneNode(true) as HTMLElement;
  card.removeAttribute('data-act');
  card.classList.remove('target', 'looking', 'duel');
  el.appendChild(card);
  fxPut(el, b, 760);
}
/** 전술이 열린다: 그 쪽 필드 위에 전술 카드가 뒤집히며 나타났다 사라진다 */
function fieldSpell(side: Side, defId: string): void {
  if (stageIsOpen()) return;
  const f = fxBox('.field');
  if (!f) return;
  const d = getDef(defId);
  const w = 118;
  const h = 164;
  const cy = side === ME ? f.y + f.h * 0.73 : f.y + f.h * 0.27;
  // '전투' 안내 띠와 겹치지 않게 띠를 걷는다
  document.querySelectorAll('#fx .banner').forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = `fspell ${side === ME ? 'me' : 'opp'}`;
  el.innerHTML = `<div class="fsp-art${artClass(d.id)}"></div><b>${esc(d.name)}</b><small>${side === ME ? '내 전술' : '상대 전술'}</small>`;
  fxPut(el, { x: f.x + f.w / 2 - w / 2, y: cy - h / 2, w, h }, 1150);
  sfx.flip();
  // 전술은 효과가 비슷한 것끼리 같은 소리 (2026-12-15 만든 사람). 열릴 때 그 범주의 소리를 한 번.
  // 효과가 바로 일어나며 그 범주의 소리를 내는 전술은 거기서 낸다: 담금질 sizzle · 용광로 anvil (2026-12-27 전용 소리로) · 찍어내기(대량생산) summon · 빼앗기·되돌리기(해킹·반품) warp · 부수기(철거) crumble · 멈춤(사건의 지평선) halt
  const fn = TACTIC_SFX[defId];
  if (fn) setTimeout(fn, 380 / pace());
}

/** 효과 범주 연출 (2026-12-14 만든 사람: 효과·애니메이션이 빈 카드가 많았다. 비슷한 효과는 같은 빛·소리로 묶는다)
 *  buff 금빛·오르는 음 / curse 붉은빛·처지는 음 / ward 흰 방패·맑은 음 / coat 광택·쓸고 가는 음(코팅·반사) /
 *  restore 초록빛·화음(회복·재부팅·귀환) / transform 보랏빛 소용돌이·휘는 음(성형·업그레이드·대류·시뮬레이션) / halt 필드 전체가 멈춘다 */
function fxCat(sel: string, cat: AbilityFx): void {
  if (cat === 'halt') {
    fieldGlow('.field', 'halt', 1500);
    sfx.halt();
    return;
  }
  fieldGlow(sel, cat, cat === 'coat' || cat === 'ward' ? 900 : 800);
  sfx[cat]();
}
/** 전술의 소리 범주 (2026-12-15): 막기 ward · 약화 curse · 강화(북돋움) buff · 피해 zap · 바꾸기 transform */
const TACTIC_SFX: Record<string, () => void> = {
  refraction: () => sfx.ward(),
  glare: () => sfx.curse(),
  microplastic: () => sfx.curse(),
  mobilization: () => sfx.buff(),
  compute_boost: () => sfx.buff(),
  patch: () => sfx.zap(),
  simulation: () => sfx.transform(),
};
/** 즉시 쓰는 강화(쓰고 버리는 카드)의 범주 */
const USED_FX: Record<string, AbilityFx> = { reboot: 'restore', molding: 'transform', upgrade: 'transform', dm_convection: 'transform', sorting: 'curse' };

/** 연출을 다시 시작한다 (같은 클래스를 떼었다 붙인다) */
function replay(el: Element | null, cls: string): void {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
/** 칸이나 땅 위에 은은한 빛이 한 번 번진다 (강화를 붙임·마천루가 올라감·비닐하우스 귀환 등) */
function fieldGlow(sel: string, cls: string, ms = 760): void {
  if (stageIsOpen()) return;
  const b = fxBox(sel);
  if (!b) return;
  const el = document.createElement('div');
  el.className = `fglow ${cls}`;
  fxPut(el, b, ms);
}
/** 신기루가 흩어진다: 칸을 떼어 와 번지며 사라지게 (그리기 전의 화면을 쓴다) */
function fieldVanish(r: UnitRef): void {
  if (stageIsOpen()) return;
  const src = document.querySelector(`#table ${unitSel(r)}`);
  const b = fxBox(unitSel(r));
  if (!src || !b) return;
  const el = document.createElement('div');
  el.className = 'fvanish';
  const card = src.cloneNode(true) as HTMLElement;
  card.removeAttribute('data-act');
  card.classList.remove('target', 'looking', 'duel');
  el.appendChild(card);
  fxPut(el, b, 700);
}
/** 유닛이 새로 나타난다: 칸 아래에서 빛기둥이 솟고 고리가 퍼진다 (찍어내기·되살리기·갈라지기·복제) */
function fieldSummon(r: UnitRef): void {
  if (stageIsOpen()) return;
  const b = fxBox(unitSel(r));
  if (!b) return;
  const el = document.createElement('div');
  el.className = 'fsummon';
  el.innerHTML = '<i></i><b></b>';
  fxPut(el, b, 700);
}
/** 그리기 전의 칸(또는 땅 띠)을 떼어 온다 */
function fxClone(sel: string): { el: HTMLElement; b: { x: number; y: number; w: number; h: number } } | null {
  const src = document.querySelector(`#table ${sel}`);
  const b = fxBox(sel);
  if (!src || !b) return null;
  const card = src.cloneNode(true) as HTMLElement;
  card.removeAttribute('data-act');
  card.classList.remove('target', 'looking', 'duel');
  return { el: card, b };
}
/** 해킹: 상대 칸의 카드가 지직거리며 내 칸으로 끌려온다 */
function fieldMove(from: UnitRef, to: UnitRef, cls = 'hack'): void {
  if (stageIsOpen()) return;
  const c = fxClone(unitSel(from));
  const t = fxBox(unitSel(to));
  if (!c || !t) return;
  const el = document.createElement('div');
  el.className = `fmove ${cls}`;
  el.style.setProperty('--dx', `${t.x - c.b.x}px`);
  el.style.setProperty('--dy', `${t.y - c.b.y}px`);
  el.appendChild(c.el);
  fxPut(el, c.b, 900);
}
/** 반품: 놓인 카드가 주인 쪽 장부로 날아간다 */
function fieldBounce(sel: string, side: Side): void {
  if (stageIsOpen()) return;
  const c = fxClone(sel);
  const t = fxBox(`.ledger.${side === ME ? 'me' : 'opp'} .portrait`);
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'fmove bounce';
  el.style.setProperty('--dx', `${t ? t.x + t.w / 2 - c.b.x - c.b.w / 2 : 0}px`);
  el.style.setProperty('--dy', `${t ? t.y + t.h / 2 - c.b.y - c.b.h / 2 : side === ME ? 200 : -200}px`);
  el.appendChild(c.el);
  fxPut(el, c.b, 800);
}
/** 철거: 건축물이 흔들리다 무너지며 먼지가 인다 */
function fieldCrumble(index: number): void {
  if (stageIsOpen()) return;
  const c = fxClone(landSel(index));
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'fcrumble';
  el.appendChild(c.el);
  el.insertAdjacentHTML('beforeend', Array.from({ length: 9 }, (_, k) => `<i style="left:${8 + k * 10.5}%;--dx:${((k - 4) * 7).toFixed(0)}px;--d:${(k % 3) * 70}ms"></i>`).join(''));
  fxPut(el, c.b, 950);
}
/** 잔해가 여러 땅에서 한 곳으로 빨려 든다 (쓰레기섬·리바이어던) */
function fieldGather(ev: Extract<GameEvent, { t: 'gather' }>): void {
  if (stageIsOpen()) return;
  const to = fxBox(ev.ref ? unitSel(ev.ref) : landSel(ev.to));
  if (!to) return;
  const tx = to.x + to.w / 2;
  const ty = to.y + to.h / 2;
  let html = '';
  ev.from.forEach((i, k) => {
    const b = fxBox(landSel(i));
    if (!b) return;
    for (let q = 0; q < 6; q++) {
      const sx = b.x + b.w * (0.2 + 0.6 * Math.random());
      const sy = b.y + b.h * (0.25 + 0.5 * Math.random());
      html += `<i style="left:${sx.toFixed(0)}px;top:${sy.toFixed(0)}px;--dx:${(tx - sx).toFixed(0)}px;--dy:${(ty - sy).toFixed(0)}px;--d:${k * 80 + q * 45}ms;--r:${Math.floor(Math.random() * 360)}deg"></i>`;
    }
  });
  const el = document.createElement('div');
  el.className = 'fgather';
  el.innerHTML = html;
  fxPut(el, { x: 0, y: 0, w: ui.tw, h: ui.th }, 1000);
}
/** 용광로: 손의 장비 카드들이 가운데로 모여 녹아 합금 한 장이 되고, 쓴 쪽 손으로 간다 */
function fieldForge(ev: Extract<GameEvent, { t: 'forge' }>): void {
  if (stageIsOpen()) return;
  const f = fxBox('.field');
  if (!f) return;
  const w = 80;
  const h = 112;
  const cy = ev.side === ME ? f.y + f.h * 0.66 : f.y + f.h * 0.34;
  const n = ev.parts.length;
  const card = (id: string, cls: string, style = '') => `<div class="fcard ${cls}" style="${style}"><div class="fsp-art${artClass(id)}"></div><b>${esc(nameOf(id))}</b></div>`;
  const el = document.createElement('div');
  el.className = `fforge ${ev.side === ME ? 'me' : 'opp'}`;
  el.innerHTML = ev.parts.map((id, k) => card(id, 'part', `--dx:${((k - (n - 1) / 2) * (w + 16)).toFixed(0)}px`)).join('') + '<i class="melt"></i>' + card(ev.result, 'res');
  fxPut(el, { x: f.x + f.w / 2 - w / 2, y: cy - h / 2, w, h }, 1900);
  setTimeout(() => sfx.anvil(), 700 / pace());
  setTimeout(() => sfx.card(), 1050 / pace());
}
/** 담금질: 쓴 쪽 손 안의 유닛 카드가 붉게 달아오른다 (상대 손은 보이지 않으니 상대 장부 위에) */
function fieldQuench(side: Side): void {
  if (stageIsOpen()) return;
  if (side === ME) document.querySelectorAll('#table [data-act="hand"].k-unit').forEach((h) => {
    const b = fxBox(`[data-act="hand"][data-uid="${(h as HTMLElement).dataset.uid}"]`);
    if (!b) return;
    const el = document.createElement('div');
    el.className = 'fglow quench';
    fxPut(el, b, 1000);
  });
  else fieldGlow('.ledger.opp .portrait', 'quench', 1000);
  sfx.sizzle();
}
/** 필드 전체 타격의 물결 (2026-12-03 만든 사람: 화면 전체를 치는 카드의 연출이 들쑥날쑥하고 없는 경우가 많았다).
 *  거신병 초호기 = 터진 칸에서 둥글게 퍼지는 충격파와 섬광, 과부하 = 필드 전체를 훑는 전류, 연산 가속 = 상대 유닛 줄을 훑는 주사선 */
/** 별의 죽음이 터지는 연출 (2026-12-06): 초신성은 칸에서 번쩍이며 고리가 퍼지고 판이 흔들린다, 중성자별은 두 줄기 빛이 돌며 맥동한다,
 *  블랙홀은 검은 원이 열리며 마주 본 상대 카드를 빨아들인다 */
const swallowed = new Set<string>();
function fieldStar(ev: Extract<GameEvent, { t: 'starDeath' }>): void {
  if (stageIsOpen()) return;
  const b = fxBox(unitSel(ev.ref));
  if (!b) return;
  const el = document.createElement('div');
  el.className = `fstar ${ev.kind}`;
  if (ev.kind === 'nova') {
    el.innerHTML = '<i class="core"></i><i class="ring"></i><i class="ring r2"></i><i class="ring r3"></i>';
    replay(document.getElementById('board'), 'quake');
    sfx.boom();
  } else if (ev.kind === 'neutron') {
    el.innerHTML = '<i class="beam"></i><i class="beam b2"></i><i class="pulse"></i><i class="pulse p2"></i><i class="core"></i>';
    sfx.pulse();
  } else {
    el.innerHTML = '<i class="disk"></i><i class="ring"></i><i class="core"></i>';
    // 마주 본 상대 카드가 소용돌이치며 빨려 든다 (뒤이은 '사라짐'은 따로 그리지 않는다)
    const os: Side = ev.ref.side === 0 ? 1 : 0;
    // 마주 본 칸, 비었으면 가까운 옆칸 (엔진이 정해 보낸다)
    const at = ev.target ?? ev.ref.slot;
    const c = at >= 0 ? fxClone(unitSel({ side: os, slot: at })) : null;
    if (c) {
      const m = document.createElement('div');
      m.className = 'fmove suck';
      m.style.setProperty('--dx', `${b.x - c.b.x}px`);
      m.style.setProperty('--dy', `${b.y - c.b.y}px`);
      m.appendChild(c.el);
      fxPut(m, c.b, 1300);
      swallowed.add(`${os}:${at}`);
    }
    replay(document.getElementById('board'), 'quake');
    sfx.suck();
  }
  fxPut(el, b, ev.kind === 'nova' ? 1300 : 1500);
}
function fieldBlast(ev: Extract<GameEvent, { t: 'blast' }>): void {
  const f = fxBox('.field');
  if (!f) return;
  let box = f;
  const el = document.createElement('div');
  el.className = `fblast ${ev.kind}`;
  if (ev.kind === 'colossus') {
    const o = ev.ref ? fxBox(unitSel(ev.ref)) : null;
    el.style.setProperty('--cx', `${(o ? o.x + o.w / 2 - f.x : f.w / 2).toFixed(0)}px`);
    el.style.setProperty('--cy', `${(o ? o.y + o.h / 2 - f.y : f.h / 2).toFixed(0)}px`);
    el.innerHTML = '<i class="flash"></i><i class="ring"></i><i class="ring r2"></i>';
    replay(document.getElementById('board'), 'quake');
    sfx.boom();
  } else {
    if (ev.targets !== 'both') {
      const a = fxBox(unitSel({ side: ev.targets, slot: 0 }));
      const z = fxBox(unitSel({ side: ev.targets, slot: RULES.slots - 1 }));
      if (a && z) box = { x: a.x, y: a.y, w: z.x + z.w - a.x, h: a.h };
    }
    el.innerHTML = '<i class="tint"></i><i class="sweep"></i>';
    // 대공포의 일제 사격은 전기가 아니라 타격이다 (docs/sound.md: 한 소리는 한 계열)
    if (ev.kind === 'flak') sfx.hit(false);
    else sfx.zap();
  }
  fxPut(el, box, ev.kind === 'colossus' ? 1100 : 820);
}

function banner(big: string, sub: string, ms = 1100): void {
  const fx = document.getElementById('fx');
  if (!fx || stageIsOpen()) return;
  fx.querySelectorAll('.banner').forEach((b) => b.remove());
  const el = document.createElement('div');
  el.className = 'banner';
  el.innerHTML = `<b>${esc(big)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), ms / pace());
}

// ── 지휘관 대사 (말풍선) ──
/** 캐릭터의 그림·이름·대사: 개성 캐릭터는 client/character-lines.ts, 정석 캐릭터는 그 덱의 지휘관 */
function heroByChar(id: string, deck?: string): Hero {
  const h = CHARACTER_HEROES[id];
  if (h) return h as Hero;
  return heroOf(characterById(id)?.deck ?? deck ?? 'glass');
}
/** 이 자리의 지휘관: 그 자리에 정해진 캐릭터 (덱이 맞지 않거나 없으면 덱의 지휘관) */
function heroFor(side: Side, deck: string): Hero {
  const id = ui.chars[side];
  return id && characterById(id)?.deck === deck ? heroByChar(id, deck) : heroOf(deck);
}
/** 그 덱의 캐릭터 중 무작위 하나 */
function rollChar(deck: string): string {
  const pool = charactersOf(deck);
  return pool[Math.floor(Math.random() * pool.length)]?.id ?? '';
}

/** 개성 캐릭터의 노림수가 판에서 이뤄지면 한 판에 한 번 말한다 (character-lines.ts의 aim) */
let aimBase: [number, number] | null = null;
function aimCheck(ev: GameEvent, v: GameView): void {
  if (ui.mode !== 'ai' || ui.said.has('aim')) return;
  const goal = characterById(ui.aiChar)?.style?.goal;
  if (!goal) return;
  const units = (sd: Side) => v.players[sd].slots.filter(Boolean).length;
  let hit = false;
  if (goal === 'fourWide') hit = (ev.t === 'placed' || ev.t === 'summoned') && units(AI) >= RULES.slots;
  else if (goal === 'skyscraper') hit = (ev.t === 'site' || ev.t === 'turnStart') && v.terrains.some((t) => t.site?.defId === 'skyscraper' && t.site.owner === AI);
  else if (goal === 'topGone') hit = (ev.t === 'steal' && ev.side === ME) || (ev.t === 'death' && ev.ref.side === ME && getDef(ev.defId).cost >= 5);
  else if (goal === 'breakAttack') {
    // 내가 공격한 전투에서 내 유닛이 상대보다 둘 이상 더 쓰러지면
    if (ev.t === 'battleStart') aimBase = v.attacker === ME ? [units(ME), units(AI)] : null;
    if (ev.t === 'battleEnd' && aimBase) {
      hit = aimBase[0] - units(ME) - (aimBase[1] - units(AI)) >= 2;
      aimBase = null;
    }
  }
  if (!hit) return;
  ui.said.add('aim');
  setTimeout(() => speak(AI, 'aim', { force: true }), 700 / pace());
}

function heroAnchor(side: Side): { x: number; y: number } | null {
  if (stageIsOpen()) {
    const a = anchor(`#stage .side[data-s="${side}"] .mini`);
    if (a) return a;
  }
  return anchor(`.ledger.${side === ME ? 'me' : 'opp'} .portrait`);
}

/** 내 말풍선이 손패를 덮으면 손패 바로 위로 올린다. 끝은 계속 초상을 향한다 (2026-12-26 아스트라의 검토: 카드 이름을 가렸다) */
function clearHand(el: HTMLElement, side: Side): void {
  if (side !== ME || stageIsOpen()) return;
  const k = ui.scale || 1;
  const b = el.getBoundingClientRect();
  const under = [...document.querySelectorAll('#board .hand .hcard')].map((c) => c.getBoundingClientRect()).filter((r) => r.left < b.right && r.right > b.left);
  const over = under.length ? (b.bottom - Math.min(...under.map((r) => r.top))) / k + 10 : 0;
  if (over <= 0) return;
  const h = b.height / k;
  el.style.top = `${(parseFloat(el.style.top) - over).toFixed(0)}px`;
  el.style.setProperty('--tail', `${Math.min(h - 14, h / 2 + over).toFixed(0)}px`);
}

function showBubble(side: Side, text: string): void {
  const talk = document.getElementById('talk');
  const p = heroAnchor(side);
  if (!talk || !p || !ui.state) return;
  talk.querySelectorAll(`.bubble[data-s="${side}"]`).forEach((b) => b.remove());
  const h = heroFor(side, ui.state.players[side].deckId);
  const el = document.createElement('div');
  const onLeft = p.x < ui.tw / 2;
  el.className = `bubble ${onLeft ? 'l' : 'r'} ${side === ME ? 'me' : 'opp'}`;
  el.dataset.s = String(side);
  // 결투 무대의 작은 초상에 붙인 말풍선은 무대가 닫힐 때 함께 지운다
  if (stageIsOpen()) el.dataset.stage = '1';
  el.innerHTML = `<small>${esc(h.title)} ${esc(h.name)}</small>${esc(text)}`;
  el.style.top = `${Math.max(40, Math.min(ui.th - 40, p.y)).toFixed(0)}px`;
  // 판에서는 장부 바깥(지도 위)에, 결투 무대에서는 작은 초상 옆에 띄운다
  if (onLeft) el.style.left = `${(stageIsOpen() ? p.x + 30 : ui.rw + 20).toFixed(0)}px`;
  else el.style.right = `${(ui.tw - p.x + 30).toFixed(0)}px`;
  talk.appendChild(el);
  clearHand(el, side);
  setTimeout(() => el.remove(), 3200);
}

function clearStageBubbles(): void {
  document.querySelectorAll('#talk .bubble[data-stage]').forEach((b) => b.remove());
}

/** 지휘관이 말한다. chance는 확률, force면 쉬는 시간과 확률을 무시한다.
 *  친구 대전에서는 내 지휘관의 말만 내 화면이 정하고 그 줄을 상대에게 보낸다. 상대 지휘관의 말은 상대 화면이 정해 보내 준 것만 띄운다
 *  (2026-12-05 만든 사람: 감정 표현과 대사가 각자 화면에서 따로 나와 서로 달랐다) */
function speak(side: Side, key: LineKey, opts: { chance?: number; force?: boolean; re?: boolean } = {}): void {
  if (!ui.state) return;
  // 레슨 판에서는 안내자만 말한다 (졸업 판은 상대도 말한다)
  if (ui.tut && !LESSONS[ui.tut.li].free) return;
  if (ui.mode === 'pvp' && side === AI) return;
  if (side === AI && ui.oppMuted) return;
  const now = Date.now();
  if (!opts.force && (now - ui.lastTalk[side] < 6000 || Math.random() > (opts.chance ?? 1))) return;
  // 시나리오의 상대는 시작할 때와 진 뒤에 그 단계의 말을 한다
  const stg = side === AI ? inStage() : null;
  const told = stg?.say ? (key === 'start' ? stg.say.start : key === 'lose' ? stg.say.end : '') : '';
  if (told) {
    ui.lastTalk[side] = now;
    showBubble(side, told);
    return;
  }
  const lines = heroFor(side, ui.state.players[side].deckId).lines[key];
  if (!lines?.length) return;
  ui.lastTalk[side] = now;
  const i = Math.floor(Math.random() * lines.length);
  showBubble(side, lines[i]);
  if (ui.mode === 'pvp' && pvp.net?.up) pvp.net.send({ t: 'talk', key, i, ...(opts.re ? { re: true } : {}) });
}

/** 상대 지휘관의 감정 표현에 내 지휘관이 가끔 자동으로 답한다 (30%, 1.4초 뒤. 2026-12-05 만든 사람: 60% → 30%).
 *  친구 대전에서는 답하는 쪽 화면이 정해 보내므로 양쪽에 같은 답이 보인다 (2026-12-05 만든 사람: '자동 대사도 있어야 재밌을 거 같아') */
function autoReply(from: Side, key: LineKey): void {
  const reply = REPLY[key];
  if (!reply || Math.random() >= 0.3) return;
  const by = other(from);
  setTimeout(() => {
    // 그사이 답하는 쪽이 직접 말했으면 자동 답은 건너뛴다
    if (Date.now() - ui.lastTalk[by] < 1200) return;
    speak(by, reply, { force: true, re: true });
  }, 1400);
}

/** 친구 대전: 상대 화면이 보낸 상대 지휘관의 말. 감정 표현이면(자동 답이 아니면) 내 지휘관이 가끔 자동으로 답한다 */
function hearTalk(key: string, i: number, re = false): void {
  if (ui.mode !== 'pvp' || !ui.state) return;
  const text = heroFor(AI, ui.state.players[AI].deckId).lines[key as LineKey]?.[i];
  if (!text) return;
  ui.lastTalk[AI] = Date.now();
  if (!ui.oppMuted) showBubble(AI, text);
  // 대사를 꺼 두었으면 보이지 않은 말에 답하지 않는다
  if (!re && !ui.oppMuted && EMOTES.some((e) => e.key === key)) autoReply(AI, key as LineKey);
}

/** 사건에 따라 가끔 말한다 (하스스톤처럼 자주는 아니게) */
function reactTo(ev: GameEvent, v: GameView): void {
  aimCheck(ev, v);
  switch (ev.t) {
    case 'turnStart':
      speak(ev.attacker, 'turn', { chance: 0.25 });
      break;
    case 'placed':
      if (ev.kind === 'unit' && ev.defId && getDef(ev.defId).cost >= 6) speak(ev.side, 'bigPlay', { chance: 0.8 });
      break;
    case 'duelEnd':
      if (ev.winner !== null) speak(ev.winner, 'duelWin', { chance: 0.3 });
      break;
    case 'death':
      if (getDef(ev.defId).cost >= 5) speak(ev.ref.side, 'unitLost', { chance: 0.5 });
      break;
    case 'hit':
      if (ev.shattered) speak(ev.to.side, 'shatter', { chance: 0.5 });
      if (ev.shattered && ev.to.side === ME) tutTip('shatter', () => true);
      break;
    case 'debris':
      for (const side of [ME, AI] as Side[]) if (v.players[side].deckId === 'plastic') speak(side, 'debris', { chance: 0.25 });
      break;
    case 'starDeath':
      speak(ev.ref.side, 'star', { chance: 0.35 });
      break;
    case 'lifeHit': {
      const victim: Side = ev.ref.side === ME ? AI : ME;
      if (ev.life > 0 && ev.life <= 8 && !ui.said.has(`low${victim}`)) {
        ui.said.add(`low${victim}`);
        setTimeout(() => speak(victim, 'lowLife', { force: true }), 900 / pace());
      }
      break;
    }
    case 'gameOver': {
      const loser: Side = ev.winner === ME ? AI : ME;
      speak(ev.winner, 'win', { force: true });
      setTimeout(() => speak(loser, 'lose', { force: true }), 1500);
      break;
    }
    default:
      break;
  }
}

const DELAY: Partial<Record<GameEvent['t'], number>> = {
  turnStart: 1000, battleStart: 900, ability: 700, summoned: 500, vanish: 700, death: 760, capture: 500, battleEnd: 400, fatigue: 700, site: 800, debris: 350, used: 600, bounce: 600, heal: 450,
  // 결투 무대 밖(전투 전 전술)의 전술 카드와 피해도 기다린다 (2026-12-03)
  spell: 1150, hit: 560, returned: 700, forge: 1900, gather: 1000,
  // 암흑물질 (2026-12-05): 자람은 한꺼번에 보이므로(playGrowRun) 여기서는 죽음과 옮김만
  starForm: 1100, starDeath: 1500, moved: 800,
};
const STAT_KO: Record<HaloStat, string> = { atk: '공격', def: '방어', hp: '체력' };

function unitName(v: GameView, r: UnitRef | undefined): string {
  if (!r) return '유닛';
  const u = v.players[r.side].slots[r.slot] ?? ui.prevView?.players[r.side].slots[r.slot];
  return u?.defId ? genName(nameOf(u.defId), u.ascend) : u ? '가려진 유닛' : '유닛';
}


function eventText(ev: GameEvent, v: GameView): string | null {
  switch (ev.t) {
    case 'dice': return `주사위 ${ev.rolls.map((r) => `${r[ME]}:${r[AI]}`).join(', ')} → ${who(ev.attacker)} 먼저 공격`;
    case 'turnStart': return `── 제 ${ev.turn} 턴 · ${who(ev.attacker)} 공격 ──`;
    case 'income': return RULES.income === 'ramp' ? `${who(ev.side)} 코스트 ${ev.souls}` : `${who(ev.side)} 코스트 +${ev.amount} → ${ev.souls}`;
    case 'draw': return ev.side === ME && ev.defId ? (ev.burned ? `손이 가득해 ${nameOf(ev.defId)}은(는) 매립지로` : `뽑음: ${nameOf(ev.defId)}`) : null;
    case 'fatigue': return `${who(ev.side)} 덱이 비어 라이프 −${ev.damage}`;
    // 칩 버그 (결투에서 살아남을 때마다): 누구의 칩 버그가 누구의 덱을 지웠는지 (2026-12-03 만든 사람: 기록에서 알아보기 어려웠다)
    case 'exile': return `${ev.side === ME ? '상대' : '내'} 칩 버그가 ${ev.side === ME ? '내' : '상대'} 덱 맨 위 ${nameOf(ev.defId)}을(를) 지웠다 (덱 −1)`;
    case 'placed': {
      const n = nameOf(ev.defId);
      if (ev.kind === 'unit') return `${who(ev.side)}: ${ROMAN[ev.target]} 칸에 ${n}`;
      if (ev.kind === 'item') return ev.enemy || ENEMY_ITEMS.has(ev.defId ?? '') ? `${who(ev.side)}: ${ev.side === ME ? '상대' : '내'} ${ROMAN[ev.target]} 칸 유닛에 ${n}` : `${who(ev.side)}: ${ROMAN[ev.target]} 칸에 강화 ${n}`;
      if (ev.kind === 'spell') return `${who(ev.side)}: 전술 칸 ${ROMAN[ev.target]}에 ${ev.defId ? n : '뒷면 전술'}`;
      if (ev.kind === 'site') return `${who(ev.side)}: ${ROMAN[ev.target]} 땅에 건축물 ${n}`;
      return `${who(ev.side)}: ${ROMAN[ev.target]} 땅을 ${n}(으)로`;
    }
    case 'shuffle': return `${who(ev.side)} 셔플: 손 안의 카드 ${ev.returned}장을 덱에 섞음 · ${ev.lifeCost ? `라이프 −${ev.lifeCost}` : `${ev.burned ? nameOf(ev.burned) : '1장'} 매립지로`} · ${ev.drawn}장 다시 뽑음`;
    case 'used': return `${who(ev.side)} ${nameOf(ev.defId)}: ${ev.text}`;
    case 'starForm': return `${who(ev.ref.side)} ${ROMAN[ev.ref.slot]} 칸에 ${FATE[ev.kind].name}: ${ev.now ? '바로 터진다' : '다음 턴에 터진다'}`;
    case 'site': return `${ROMAN[ev.index]} ${nameOf(ev.defId)}(${who(ev.side)}): ${ev.text}`;
    case 'debris': return `${ROMAN[ev.index]} 땅 잔해 ${ev.count}개`;
    case 'battleStart': return '전투 시작';
    case 'duelStart': return `결투 · ${ROMAN[ev.index]} ${nameOf(ev.terrain)} · ${unitName(v, ev.att)} 대 ${unitName(v, ev.dfd)}`;
    case 'reveal': return `${who(ev.ref.side)} ${nameOf(ev.defId)} 정체를 드러냄`;
    case 'spell': return `${who(ev.ref.side)} 전술 ${nameOf(ev.defId)}: ${getDef(ev.defId).text}`;
    case 'cancel': return `${who(ev.side)}의 전술 ${nameOf(ev.defId)}이(가) 해킹으로 무효`;
    case 'bounce': return `${who(ev.side)}의 ${nameOf(ev.defId)}이(가) 반품되어 손으로`;
    case 'steal': return ev.to === null ? `${who(ev.side)}의 ${nameOf(ev.defId)}이(가) 해킹당해 쓰러짐 (필드가 가득 차 상대 매립지로)` : `${who(ev.side)}의 ${nameOf(ev.defId)}을(를) 해킹으로 빼앗김`;
    // 칩 버그의 말풍선 글은 그 유닛 입장이라 기록에는 위 'exile' 줄만 남긴다
    case 'ability': return v.players[ev.ref.side].slots[ev.ref.slot]?.defId === 'chip_bug' && ev.text.includes('소멸') ? null : `${unitName(v, ev.ref)}: ${ev.text}`;
    // 지워진 동전은 기록에도 적지 않는다 (2026-12-16 만든 사람: 아예 안 보이게. 눈부심이 열릴 때 '상대 동전 n개가 지워진다'만 남는다)
    case 'coins': return `${unitName(v, ev.ref)} 동전 ${ev.flips.map((f) => (f ? '앞' : '뒤')).join('') || '없음'} → ${ev.strikes}번 ${ev.ref.side === ui.state?.attacker ? '친다' : '반격'}`;
    case 'hit': return `${unitName(v, ev.to)} −${ev.damage} (체력 ${Math.max(0, ev.hp)})${ev.shattered ? ' · 깨짐' : ''}`;
    case 'heal': return `${unitName(v, ev.ref)} 체력 +${ev.amount}`;
    case 'summoned': return `${who(ev.ref.side)} ${ROMAN[ev.ref.slot]} 칸에 ${nameOf(ev.defId)} 등장`;
    // 신기루: 전투가 끝나 사라지는 것은 '전투 끝'으로 충분하다
    case 'vanish': return null;
    case 'death': return ev.defId === 'mirage_image' ? `${who(ev.ref.side)} 신기루가 흩어졌다` : `${who(ev.ref.side)} ${nameOf(ev.defId)} 쓰러짐${ev.next ? ' → 다음 턴 손으로' : ev.to === 'hand' ? ' → 손으로' : ev.to === 'deck' ? ' → 덱 맨 뒤로' : ev.to === 'gone' ? ' → 사라짐' : ' → 매립지'}`;
    case 'returned': return ev.to === 'hand' ? `${who(ev.side)} ${nameOf(ev.defId)}이(가) 비닐하우스에서 손으로 돌아왔다` : `${who(ev.side)} 손 안이 가득 차 ${nameOf(ev.defId)}은(는) 매립지로 갔다`;
    case 'noKill': return '아무도 쓰러지지 않았다 · 깎인 체력은 남는다';
    case 'duelEnd': return ev.winner === null ? null : `결투 승리: ${who(ev.winner)}`;
    case 'capture': return `${ROMAN[ev.index]} 땅이 ${who(ev.side)}의 것이 됐다`;
    case 'release': return ev.why === 'enemy' ? `비어 있던 ${ROMAN[ev.index]} 땅에 ${who(ev.side === ME ? AI : ME)} 유닛이 들어서 ${who(ev.side)}의 점거가 풀렸다` : `${who(ev.side)} 유닛이 ${ev.why === 'death' ? '쓰러져' : '자리를 떠나'} ${ROMAN[ev.index]} 땅 점거가 풀렸다`;
    // 빈 칸에서 친 라이프는 블랙홀 (별의 죽음 카드는 유닛이 아니다, 2026-12-17)
    case 'lifeHit': return `라이프 공격 · ${unitName(v, ev.ref) === '유닛' ? '블랙홀' : unitName(v, ev.ref)} → ${who(ev.ref.side === ME ? AI : ME)} −${ev.damage} (라이프 ${Math.max(0, ev.life)})`;
    case 'lifeGain': return `${who(ev.side)} 라이프 +${ev.amount} (라이프 ${ev.life})`;
    case 'battleEnd': return '전투 끝';
    case 'gameOver': return `${who(ev.winner)} 승리`;
    default: return null;
  }
}

/** 카드를 놓았다: 손에서 그 자리로 날아가고 (client/motion.ts), 닿는 순간 그 카드의 빛과 소리가 난다 */
function placeCard(ev: Extract<GameEvent, { t: 'placed' }>): void {
  const onEnemy = ev.kind === 'item' && (!!ev.enemy || ENEMY_ITEMS.has(ev.defId ?? ''));
  const sel = ev.kind === 'terrain' || ev.kind === 'site' ? landSel(ev.target) : ev.kind === 'spell' ? tacSel(ev.side, ev.target) : unitSel({ side: onEnemy ? (ev.side === ME ? AI : ME) : ev.side, slot: ev.target });
  const id = ev.defId ?? '';
  // 비용 6 이상은 더 높이 들렸다 떨어지고 탁자가 울린다
  const heavy = ev.kind === 'unit' && !!id && getDef(id).cost >= 6;
  motionPlaced({
    mine: ev.side === ME,
    sel,
    kind: ev.kind,
    defId: ev.defId,
    face: id ? cardFace(id) : '',
    heavy,
    land: () => {
      if (stageIsOpen() || ui.screen !== 'game') return;
      if (ev.side === AI) pop(sel, ev.kind === 'spell' ? '전술' : nameOf(ev.defId), 'word');
      if (ev.kind === 'unit') {
        sfx.land(heavy);
        if (heavy) replay(document.getElementById('board'), 'thump');
      } else if (ev.kind === 'spell') sfx.lay();
      else if (ev.kind === 'item') {
        // 강화를 붙이거나 건축물을 세우면 그 자리에 빛이 번진다 (2026-12-03: 내 강화는 아무 연출 없이 붙었다)
        // 코팅은 따로: 코팅될 때와 상대 전술을 튕겨낼 때 같은 연출 (2026-12-14 만든 사람)
        // 2026-12-15 만든 사람: 강화는 강화끼리 소리를 하나로 (빛은 범주대로)
        if (!USED_FX[id] && id !== 'recycling' && id !== 'replicate' && !id.startsWith('dm_')) fieldGlow(sel, id === 'coating' ? 'coat' : onEnemy ? 'curse' : 'buff', id === 'coating' ? 900 : 800);
        sfx.equip();
      } else if (ev.kind === 'site') {
        fieldGlow(sel, 'rise', 900);
        sfx.build();
      }
    },
  });
}
/** 내 준비 행동에 딸린 사건: 카드가 닿은 뒤에 연출한다 (전에는 AI와 둘 때 내 강화 · 건축의 빛과 소리가 나지 않았다, 2026-12-26) */
const AFTER_PLACE = new Set<GameEvent['t']>(['used', 'heal', 'summoned', 'ability', 'debris', 'gather', 'site']);

/** 내가 놓거나 섞은 카드를 움직인다 (혼자 하기와 친구 대전 모두). 그리기 전에 부른다 */
function myMove(events: GameEvent[]): void {
  for (const ev of events) {
    if (ev.t === 'placed') placeCard(ev);
    if (ev.t === 'shuffle') motionShuffle(true);
  }
  const rest = events.filter((e) => AFTER_PLACE.has(e.t));
  if (!rest.length) return;
  const my = gen;
  setTimeout(() => {
    if (my === gen && ui.view && ui.screen === 'game' && !stageIsOpen()) for (const ev of rest) onEvent(ev, ui.view);
  }, 300 / ui.speed);
}

function onEvent(ev: GameEvent, v: GameView): void {
  switch (ev.t) {
    case 'turnStart':
      ui.status = `${ev.attacker === ME ? '내가' : '상대가'} 공격하는 턴`;
      banner(`제 ${ev.turn} 턴`, ev.attacker === ME ? '내가 공격 · 먼저 놓는다' : '상대가 공격 · 상대가 먼저 놓는다');
      // 숨은 덱이 나오면 첫 턴에 알린다 (2026-12-05: 무작위로만 나오는 덱이라 처음 보는 사람이 많다)
      if (ev.turn === 1) {
        const dark = ([ME, AI] as Side[]).filter((sd) => v.players[sd].deckId === 'dark');
        if (dark.length) {
          // 2026-12-05 만든 사람: '숨은 덱 {암흑물질}'만 띄운다
          setTimeout(() => banner('숨은 덱 {암흑물질}', '', 2400), 1150 / pace());
        }
      }
      break;
    case 'prepTurn':
      if (ev.side === ME) ui.status = v.attacker === ME ? '내가 먼저 놓을 차례' : '상대 배치를 보고 응수할 차례';
      else ui.status = '상대가 준비하는 중';
      break;
    case 'placed':
      placeCard(ev);
      break;
    case 'draw':
      motionDraw(ev.side === ME, ev.side === ME && ev.burned && ev.defId ? cardFace(ev.defId) : undefined);
      break;
    case 'shuffle':
      motionShuffle(ev.side === ME);
      if (ev.side === AI) ui.status = '상대 셔플';
      break;
    case 'used': {
      // 분리수거처럼 상대 유닛에 쓰는 강화는 상대 칸 위에 띄운다
      const at = unitSel({ side: ev.enemy || ENEMY_ITEMS.has(ev.defId ?? '') ? (ev.side === ME ? AI : ME) : ev.side, slot: ev.target });
      pop(at, nameOf(ev.defId), 'word');
      const cat = USED_FX[ev.defId ?? ''];
      if (cat) fieldGlow(at, cat, 800);
      // 쓰고 버리는 강화도 같은 강화 소리 (2026-12-15)
      sfx.equip();
      break;
    }
    case 'site':
      if (ev.fx === 'demolish') {
        fieldCrumble(ev.index);
        sfx.crumble();
      } else {
        fieldGlow(landSel(ev.index), ev.fx === 'rise' ? 'rise' : 'site', 900);
        if (ev.fx === 'rise') sfx.build();
        else sfx.buff();
      }
      pop(landSel(ev.index), ev.text, 'word');
      break;
    case 'debris':
      // 잔해가 0이 되는 것(삼킴·모임·재활용)은 딱지가 사라지는 것으로 충분하다
      if (ev.count) {
        pop(landSel(ev.index), `잔해 ${ev.count}`, 'word');
        sfx.rattle();
      }
      break;
    case 'gather':
      fieldGather(ev);
      sfx.rattle();
      break;
    case 'forge':
      fieldForge(ev);
      break;
    case 'battleStart':
      ui.status = '전투 · 공격 유닛이 왼쪽부터 한 번씩';
      // 2026-12-18 만든 사람: 밑 설명('마주 본 적과, 없으면…')은 무의미하다 → 제목만.
      // 2026-12-19 만든 사람: 띠가 다음 장면(페트병 궁수 '저격' 등)을 가리지 않게, 띠는 전투 시작 장면 길이만큼만 (전엔 1200으로 300 겹쳤다)
      banner('전투', '', DELAY.battleStart);
      break;
    case 'duelStart':
      ui.hl = { terrain: ev.index, refs: [ev.att, ev.dfd] };
      break;
    case 'summoned':
      if (ev.defId === 'mirage_image') {
        // 신기루가 떠오른다: 기둥 빛 대신 일렁임
        fieldGlow(unitSel(ev.ref), 'mirage', 800);
        sfx.mirage();
        break;
      }
      fieldSummon(ev.ref);
      pop(unitSel(ev.ref), '등장', 'word');
      sfx.summon();
      break;
    case 'vanish':
      fieldVanish(ev.ref);
      sfx.dispel();
      break;
    case 'steal':
      if (ev.to !== null) {
        fieldMove({ side: ev.side, slot: ev.slot }, { side: ev.side === 0 ? 1 : 0, slot: ev.to });
        pop(unitSel({ side: ev.side === 0 ? 1 : 0, slot: ev.to }), '빼앗음', 'word');
        sfx.warp();
      } else {
        fieldDeath({ side: ev.side, slot: ev.slot });
        sfx.death();
      }
      break;
    case 'bounce':
      sfx.warp();
      if (ev.kind === 'site') {
        fieldBounce(landSel(ev.slot), ev.side);
        pop(landSel(ev.slot), '반품', 'word');
      } else {
        if (ev.kind === 'unit') fieldBounce(unitSel({ side: ev.side, slot: ev.slot }), ev.side);
        else fieldGlow(unitSel({ side: ev.side, slot: ev.slot }), 'curse');
        pop(unitSel({ side: ev.side, slot: ev.slot }), '반품', 'word');
      }
      break;
    case 'death':
      if (ev.to === 'gone' && swallowed.delete(`${ev.ref.side}:${ev.ref.slot}`)) break;
      if (ev.defId === 'mirage_image') {
        // 신기루가 결투에서 맞아 흩어진다
        fieldVanish(ev.ref);
        pop(unitSel(ev.ref), '흩어짐', 'word');
        sfx.dispel();
        break;
      }
      fieldDeath(ev.ref);
      pop(unitSel(ev.ref), ev.next ? '다음 턴 손으로' : ev.to === 'hand' ? '손으로' : ev.to === 'deck' ? '덱 맨 뒤로' : '쓰러짐', 'word');
      sfx.death();
      if (ev.to === 'hand' || ev.to === 'deck') setTimeout(() => sfx.restore(), 250 / pace());
      break;
    case 'returned':
      if (ev.index >= 0) {
        fieldGlow(landSel(ev.index), 'return', 900);
        pop(landSel(ev.index), ev.to === 'hand' ? `${nameOf(ev.defId)} 손으로` : '손 안이 가득 참', 'word');
        if (ev.to === 'hand') sfx.restore();
      }
      break;
    case 'grow': {
      // 헤일로가 자란다 (턴 시작에 모든 헤일로가 한꺼번에): 은은한 별빛과 오른 수치
      const n = (k: HaloStat) => ev.stats.filter((x) => x === k).length;
      const sign = ev.drain ? '−' : '+';
      const txt = (['atk', 'def', 'hp'] as HaloStat[]).filter((k) => n(k)).map((k) => `${STAT_KO[k]}${sign}${n(k)}`).join(' ');
      // 중성자별이 나눠 준 수치는 자람이 아니다: 푸른 중성자별 빛과 '중성자별' 머리말 (2026-12-07)
      if (ev.drain) {
        // 초신성 폭발에 깎인 상대 스탯 (2026-12-17)
        fieldGlow(unitSel(ev.ref), 'curse', 800);
        pop(unitSel(ev.ref), `초신성 폭발 ${txt}`, 'word');
        sfx.curse();
      } else if (ev.gift) {
        fieldGlow(unitSel(ev.ref), 'gift', 800);
        pop(unitSel(ev.ref), `${ev.gift === 'nova' ? '초신성 폭발' : '중성자별'} ${txt}`, 'word gift');
        sfx.buff();
      } else {
        fieldGlow(unitSel(ev.ref), 'grow', 700);
        pop(unitSel(ev.ref), txt, 'word grow');
        sfx.grow();
      }
      break;
    }
    case 'starForm':
      // 별의 죽음 카드가 생긴다: 조용히 모여드는 빛 (터지는 것은 다음 턴)
      fieldGlow(unitSel(ev.ref), `form ${ev.kind}`, 1000);
      pop(unitSel(ev.ref), `${FATE[ev.kind].name} · ${ev.now ? '붕괴' : '곧 붕괴'}`, `word star ${ev.kind}`);
      sfx.starForm();
      break;
    case 'starDeath':
      // 별의 죽음이 터진다 (2026-12-06 만든 사람: 효과가 날 때 알맞은 연출)
      fieldStar(ev);
      pop(unitSel(ev.ref), FATE[ev.kind].name, `word star ${ev.kind}`);
      break;
    case 'moved':
      // 성간 이동: 카드가 별빛을 끌며 옮겨 간다 (자리를 바꾸면 둘 다)
      fieldMove({ side: ev.side, slot: ev.from }, { side: ev.side, slot: ev.to }, 'warp');
      sfx.warp();
      if (ev.swap) fieldMove({ side: ev.side, slot: ev.to }, { side: ev.side, slot: ev.from }, 'warp');
      break;
    case 'hit':
      fieldHit(ev.to, ev.damage);
      pop(unitSel(ev.to), ev.damage ? `−${ev.damage}` : '막음', ev.damage ? 'dmg' : 'word');
      break;
    case 'spell':
      fieldSpell(ev.ref.side, ev.defId);
      if (ev.defId === 'quenching') {
        const side = ev.ref.side;
        setTimeout(() => fieldQuench(side), 650 / pace());
      }
      break;
    case 'heal':
      pop(unitSel(ev.ref), `+${ev.amount}`, 'heal');
      fxCat(unitSel(ev.ref), 'restore');
      break;
    case 'ability':
      // 총동원의 두 번째 전투는 띠로 알린다
      if (ev.fx) fxCat(unitSel(ev.ref), ev.fx);
      if (ev.text.startsWith('총동원: 살아남은')) banner('총동원', '살아남은 유닛끼리 한 번 더 싸운다', 1300);
      else pop(unitSel(ev.ref), ev.text.length > 14 ? `${ev.text.slice(0, 13)}…` : ev.text, 'word');
      break;
    case 'capture':
      pop(landSel(ev.index), ev.side === ME ? '내 땅' : '상대 땅', 'word');
      sfx.capture();
      break;
    case 'release':
      pop(landSel(ev.index), '점거 풀림', 'word');
      break;
    case 'exile':
      // 칩 버그: 덱 맨 위 카드가 타 사라진다 (2026-12-14: 연출이 없었다)
      fieldGlow(`.ledger.${ev.side === ME ? 'me' : 'opp'} .portrait`, 'curse', 800);
      pop(`.ledger.${ev.side === ME ? 'me' : 'opp'} .portrait`, `${nameOf(ev.defId)} 소멸`, 'word');
      sfx.burn();
      break;
    case 'lifeHit':
      if (!stageIsOpen()) sfx.life();
      break;
    case 'lifeGain':
      // 블랙홀이 삼킨 만큼 내 라이프가 찬다 (2026-12-17)
      fieldGlow(`.ledger.${ev.side === ME ? 'me' : 'opp'} .life`, 'gift', 800);
      pop(`.ledger.${ev.side === ME ? 'me' : 'opp'} .life`, `라이프 +${ev.amount}`, 'word gift');
      sfx.restore();
      break;
    case 'duelEnd':
    case 'battleEnd':
      ui.hl = {};
      if (ev.t === 'battleEnd') ui.status = '전투 끝';
      break;
    case 'gameOver':
      // 연출은 play()가 이어서 한다 (finale). 결과 창은 그 뒤에 뜬다
      ui.inspect = null;
      ui.selected = null;
      break;
    default:
      break;
  }
}

async function showDice(ev: Extract<GameEvent, { t: 'dice' }>): Promise<void> {
  return new Promise((resolve) => {
    ui.dice = { rolls: ev.rolls, attacker: ev.attacker, rolling: true, idx: 0, done: resolve };
    ui.overlay = 'dice';
    // 두 주사위가 함께 구르며 눈이 바뀌다가 멈춘다. 같은 눈이면 잠깐 보여 주고 다시 굴린다
    const roll = (i: number) => {
      if (!ui.dice) return;
      ui.dice.idx = i;
      ui.dice.rolling = true;
      render();
      sfx.dice();
      // 입체 주사위를 던진다: 굴러 들어와 튀다가 나온 눈을 위로 하고 멈춘다 (CSS, 1.05초)
      setTimeout(() => {
        if (!ui.dice) return;
        ui.dice.rolling = false;
        render();
        if (i < ui.dice.rolls.length - 1) setTimeout(() => roll(i + 1), 1100);
      }, 1150);
    };
    roll(0);
  });
}

/** 한꺼번에 보이는 사건 하나를 받아들인다: 기록 줄, 화면용 정보, 칸 위 연출 (그리기와 기다리기는 부르는 쪽에서) */
function absorb(res: Step, k: number): void {
  const ev = eventFor(res.events[k], ME);
  ui.prevView = ui.view;
  ui.view = viewAt(res, k);
  const line = eventText(ev, ui.view);
  if (line) ui.log.unshift(line);
  onEvent(ev, ui.view);
  reactTo(ev, ui.view);
}

/** 쓰러짐 묶음에 끼어도 되는 사건 (잔해가 쌓이고, 키메라가 갈라지고, 능력 줄이 붙는다) */
const DEATH_RUN = new Set<GameEvent['t']>(['death', 'debris', 'summoned', 'ability', 'returned']);
/** 이 쓰러짐 뒤로 (묶음 안에서) 쓰러짐이 더 있나 */
function moreDeaths(res: Step, i: number): boolean {
  for (let k = i + 1; k < res.events.length && DEATH_RUN.has(res.events[k].t); k++) if (res.events[k].t === 'death') return true;
  return false;
}
/** 이어지는 쓰러짐을 한꺼번에 치운다. 처리한 마지막 사건 번호를 돌려준다 */
async function playDeathRun(res: Step, i: number): Promise<number> {
  let k = i;
  // 칸을 떼어 오는 연출(fieldDeath)이 그리기 전의 화면을 쓰므로 모두 받아들인 뒤에 한 번 그린다
  while (k < res.events.length && DEATH_RUN.has(res.events[k].t)) absorb(res, k++);
  render();
  await sleep(820 / pace());
  return k - 1;
}
/** 이어지는 헤일로 자람을 한꺼번에: 모두 받아들인 뒤 한 번 그리고 잠깐 기다린다 */
async function playGrowRun(res: Step, i: number): Promise<number> {
  let k = i;
  if (stageIsOpen()) {
    stageClose();
    clearStageBubbles();
  }
  while (k < res.events.length && res.events[k].t === 'grow') absorb(res, k++);
  render();
  await sleep(650 / pace());
  return k - 1;
}
/** 필드 전체 타격: (결투 무대에서 거신병이 터지면 무대에서 노심 폭발을 보이고 무대를 닫은 뒤) 물결 → 모든 피해를 한꺼번에 → 쓰러진 유닛을 한꺼번에 */
async function playBlast(res: Step, i: number): Promise<number> {
  const ev = res.events[i] as Extract<GameEvent, { t: 'blast' }>;
  if (ev.kind === 'meteor') return playMeteor(res, i);
  if (stageIsOpen()) {
    const d = stageEvent(ev, ui.view!, ui.prevView, null) ?? 0;
    if (d) await sleep(d / pace());
    stageClose();
    clearStageBubbles();
    ui.hl = {};
    render();
    await sleep(420 / pace());
  } else render();
  fieldBlast(ev);
  await sleep((ev.kind === 'colossus' ? 380 : 300) / pace());
  let k = i + 1;
  const n = res.events.length;
  while (k < n && ['hit', 'heal', 'ability'].includes(res.events[k].t)) absorb(res, k++);
  render();
  await sleep(950 / pace());
  if (k < n && res.events[k].t === 'death') return playDeathRun(res, k);
  return k - 1;
}

/** 별이 떨어진다 (유성우 · 이리듐 공룡의 운석, 시즌 1): 한꺼번에가 아니라 별 하나씩 차례로. 별이 꽂히는 때에 피해가 뜨고 타격 소리가 난다
 *  (소리는 새로 두지 않는다: 맞았으면 `hit`, 피해가 없으면 `block`. docs/sound.md) */
async function playMeteor(res: Step, i: number): Promise<number> {
  if (stageIsOpen()) {
    stageClose();
    clearStageBubbles();
    ui.hl = {};
    render();
    await sleep(420 / pace());
  } else render();
  let k = i + 1;
  const n = res.events.length;
  while (k < n && (res.events[k].t === 'hit' || res.events[k].t === 'ability')) {
    const e = res.events[k];
    if (e.t === 'hit') {
      fieldMeteor(e.to);
      await sleep(220 / pace());
      absorb(res, k++);
      if (e.damage > 0) sfx.hit(false);
      else sfx.block();
      render();
      await sleep(240 / pace());
    } else {
      // 코팅 · 방공호 · 굴절이 별을 막았다
      absorb(res, k++);
      render();
      await sleep(320 / pace());
    }
  }
  await sleep(380 / pace());
  if (k < n && res.events[k].t === 'death') return playDeathRun(res, k);
  return k - 1;
}

/** 재생할 한 걸음. 친구 대전에서는 서버가 사건마다의 화면(views)을 가려서 보내고 전체 상태(frames)는 없다 */
type Step = StepResult & { views?: GameView[] };
const viewAt = (res: Step, k: number): GameView => (res.views ? res.views[k] : getView(res.frames[k], ME));

/** 판 세대 (2026-12-14 출시 전 점검): 새 판을 열거나 덱 고르기로 나가면 바뀐다.
 *  결과 창은 '판 끝' 사건에서 바로 뜨고 연출은 조금 더 이어진다. 그 사이 '한 판 더'를 누르면 새 판이 열린 뒤
 *  지난 판의 연출이 끝나며 지난 판 상태와 결과 창을 다시 덮어써, 새 판은 첫 주사위에서 멈췄다. 연출과 AI는 자기 세대가 아니면 손을 뗀다 */
let gen = 0;
/** 판의 끝: 탁자의 마무리 뒤 결과 창이 놓이는 때에 결과 소리와 재료 조각 (client/finale.ts) */
async function finale(winner: Side, v: GameView, broken: boolean, wait: number): Promise<void> {
  const my = gen;
  const win = winner === ME;
  const loser = other(winner);
  const p = v.players[loser];
  // 라이프 공격이면 무대에서 이미 깨졌다
  await finalePlay({ win, winner, loser, facLose: deckName(p.deckId), heart: p.life <= 0 && !broken, wait, speed: ui.speed });
  if (my !== gen) return;
  setTimeout(() => {
    if (my !== gen) return;
    if (win) sfx.victory();
    else sfx.defeat();
    finaleLand(win, deckName(v.players[ME].deckId));
  }, shiftResult(win));
}
async function play(res: Step): Promise<void> {
  const my = gen;
  // 연출 중 오류가 나면 남은 연출을 건너뛰고 끝 상태로 간다 (2026-12-19 만든 사람: 대전 중 '상대 차례'에서 멈췄다.
  // 오류가 바깥으로 새면 판 상태가 바뀌지 않은 채 AI가 멈췄다)
  try {
    for (let i = 0; i < res.events.length; i++) {
      if (my !== gen) return;
      const ev = eventFor(res.events[i], ME);
      ui.prevView = ui.view;
      ui.view = viewAt(res, i);
      if (ev.t === 'dice') {
        await showDice(ev);
        ui.overlay = null;
        // 첫 손패를 덱에서 한 장씩 나눠 준다 (손패는 다음 사건의 화면부터 있다). 다 받을 즈음 턴 띠가 뜬다
        motionDeal();
        if (i + 1 < res.events.length) ui.view = viewAt(res, i + 1);
        render();
        await sleep(780 / pace());
        if (my !== gen) return;
        // 친구 대전은 양쪽 화면에서 같은 차례로 (먼저 앉은 쪽이 먼저)
        const [s1, s2]: Side[] = ui.mode === 'pvp' ? [0, 1] : [AI, ME];
        speak(s1, 'start', { force: true });
        setTimeout(() => speak(s2, 'start', { force: true }), 1600);
      }
      // 헤일로는 턴 시작에 한꺼번에 자란다: 이어지는 자람을 한 번에 보인다 (2026-12-05, 2026-12-07 페이스마다 → 턴마다)
      if (ev.t === 'grow') {
        try {
          i = await playGrowRun(res, i);
        } catch (err) {
          console.warn('표시 오류', ev, err);
          render();
        }
        continue;
      }
      // 전투가 끝나 사라지는 신기루는 한꺼번에 (2026-12-16)
      if (ev.t === 'vanish' && !stageIsOpen()) {
        let k = i;
        while (k < res.events.length && res.events[k].t === 'vanish') absorb(res, k++);
        render();
        await sleep(700 / pace());
        i = k - 1;
        continue;
      }
      // 필드 전체 타격과 이어지는 쓰러짐은 한꺼번에 보인다 (2026-12-03)
      if (ev.t === 'blast' || (ev.t === 'death' && !stageIsOpen() && moreDeaths(res, i))) {
        try {
          i = ev.t === 'blast' ? await playBlast(res, i) : await playDeathRun(res, i);
        } catch (err) {
          console.warn('표시 오류', ev, err);
          render();
        }
        continue;
      }
      let line: string | null = null;
      let staged: number | null = null;
      const onStage = stageIsOpen();
      try {
        line = eventText(ev, ui.view);
        if (line) ui.log.unshift(line);
        // 결투 무대: 결투와 라이프 공격은 탁자 한가운데서 연출한다
        if (stageIsOpen() && !stageKeeps(ev)) {
          stageClose();
          clearStageBubbles();
          // 판의 끝은 걷히는 무대 밑에서 바로 이어진다: 먼저 그리면 쓰러진 모습이 잠깐 보였다가 다시 일어선다
          if (ev.t !== 'gameOver') render();
          if (ev.t !== 'gameOver') await sleep((ev.t === 'duelStart' || ev.t === 'lifeHit' ? 750 : 300) / pace());
        }
        if (ev.t === 'duelStart' || ev.t === 'lifeHit') document.querySelectorAll('#talk .bubble').forEach((b) => b.remove());
        staged = stageEvent(ev, ui.view, ui.prevView, line);
        onEvent(ev, ui.view);
        reactTo(ev, ui.view);
      } catch (err) {
        console.warn('표시 오류', ev, err);
      }
      render();
      if (ev.t === 'gameOver') {
        await finale(ev.winner, ui.view, res.events.slice(0, i).some((e) => e.t === 'lifeHit' && e.life <= 0), onStage ? 260 : 0);
        if (my !== gen) return;
        // 판이 끝난 뒤의 사건(신기루가 사라짐, 전투 끝)은 보이지 않고 기록만 남긴다: 꺼진 탁자가 다시 밝아졌다
        for (let j = i + 1; j < res.events.length; j++) {
          const rest = eventText(eventFor(res.events[j], ME), viewAt(res, j));
          if (rest) ui.log.unshift(rest);
        }
        break;
      }
      const d = staged ?? (ev.t === 'placed' ? (ev.side === AI ? 540 : 300) : ev.t === 'debris' && !ev.count ? 120 : (DELAY[ev.t] ?? 0));
      if (d) await sleep(d / pace());
    }
  } catch (err) {
    noteError('연출', err);
  }
  if (my !== gen) return;
  if (stageIsOpen()) {
    stageClose();
    clearStageBubbles();
  }
  ui.state = res.state;
  ui.prevView = null;
  ui.view = getView(res.state, ME);
  ui.hl = {};
  if (res.state.phase === 'over') {
    ui.overlay = 'over';
    // AI와 둔 판의 보상 (2026-12-19). 튜토리얼과 친구 대전은 빼고
    ui.prize = ui.mode === 'ai' && !ui.tut ? gamePrize(res.state.winner === ME, silverMul(), essenceMul()) : null;
    // 승리의 호른(1.3초)이 잦아들 즈음 은화가 지갑으로 간다
    if (ui.prize) rewardPrize(ui.prize, 1650, ui.scale);
    // 싱글플레이 기록 (2026-12-20, 등급 조건): 기본 덱이었나, 덱의 Pow, 상대 실력
    if (ui.mode === 'ai' && !ui.tut) {
      const me = res.state.players[ME];
      const stg = inStage();
      recordSingle(ui.gameKey, { win: res.state.winner === ME, deck: me.deckId, base: !me.list, pow: listPoints(me.list ?? getDeck(me.deckId).cards), level: stg?.level ?? ui.aiLevel, char: ui.aiChar });
      // 시나리오: 처음 깬 단계의 보상은 메시지함으로 간다
      if (stg && ui.sc && res.state.winner === ME) {
        ui.sc.first = clearStage(ui.sc.season, stg.n);
        if (ui.sc.first) stageFirstClear(stg);
      }
    }
  }
  render();
}

// ── 오류 기록 (2026-12-19 만든 사람: 대전 중 '상대 차례'에서 멈췄다) ──
// 기기에서 난 오류를 남겨 두고, 설정에서 지금 판과 함께 복사해 보낼 수 있게 한다 (최근 5개)
const ERR_KEY = 'materials-errors';
interface ErrNote {
  at: string;
  where: string;
  msg: string;
  stack: string;
}
function errNotes(): ErrNote[] {
  try {
    return JSON.parse(localStorage.getItem(ERR_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function noteError(where: string, err: unknown): void {
  console.warn(where, err);
  const e = err instanceof Error ? err : new Error(String(err));
  try {
    const note: ErrNote = { at: new Date().toISOString(), where, msg: e.message, stack: (e.stack ?? '').split('\n').slice(0, 6).join('\n') };
    localStorage.setItem(ERR_KEY, JSON.stringify([note, ...errNotes()].slice(0, 5)));
  } catch {
    /* 저장소를 못 쓰면 콘솔에만 */
  }
}
window.addEventListener('error', (e) => noteError('잡히지 않은 오류', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => noteError('잡히지 않은 오류', e.reason));
let errMsg = '';
async function copyErrors(): Promise<void> {
  const app = document.querySelector('meta[name="materials-app"]')?.getAttribute('content') ?? '';
  const text = JSON.stringify({ app, errors: errNotes(), game: snap() });
  try {
    await navigator.clipboard.writeText(text);
    errMsg = '복사했습니다. 대화창에 붙여 넣어 보내 주세요.';
  } catch {
    errMsg = '복사하지 못했습니다.';
  }
  render();
}

// 마스터 AI는 웹 워커에서 (화면이 멈추지 않게). 워커를 못 쓰면 화면에서 그냥 생각한다
let worker: Worker | null | undefined;
let jobId = 0;
function aiWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new AiWorker();
  } catch {
    worker = null;
  }
  return worker;
}
/** 새 엔진으로 한 수 (2026-12-05 만든 사람: 입문·기본·마스터를 새 엔진으로 확정). 캐릭터의 성향을 싣는다.
 *  마스터를 화면에서 생각해야 하면(워커를 못 쓰면) 워커와 같은 6초 예산으로 (2026-12-18 외부 리뷰 C05: 예산 없이 오래 멈출 수 있었다) */
const chooseNew = (level: AiLevel, state: GameState, side: Side, char?: string): Action =>
  chooseAt(level, state, side, char ? characterById(char)?.style : undefined, level === 'master' ? { budgetMs: 6000 } : {}).action;
function think(level: AiLevel, state: GameState, side: Side): Promise<Action> {
  const char = ui.aiChar;
  const w = level === 'master' ? aiWorker() : null;
  if (!w) return Promise.resolve(chooseNew(level, state, side, char));
  const id = ++jobId;
  return new Promise((resolve) => {
    // 답·오류·시간 초과 모두 한 곳에서 정리한다: 두 수신기와 타이머를 떼고 한 번만 끝낸다 (2026-12-18 외부 리뷰 C05:
    // 오류 수신기가 수마다 쌓여, 오류 한 번에 지난 요청들의 대신 두기까지 돌았다)
    let done = false;
    const finish = (a: Action | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
      if (a) return resolve(a);
      // 워커가 답하지 않거나 오류: 끄고, 화면에서 '기본' 깊이로 대신 둔다 (2026-12-14: 같은 마스터를 화면에서 다시 생각하면 화면이 오래 멈췄다)
      w.terminate();
      if (worker === w) worker = undefined;
      resolve(chooseNew('basic', state, side, char));
    };
    const onMsg = (e: MessageEvent<{ id: number; action: Action }>) => {
      if (e.data.id === id) finish(e.data.action);
    };
    const onErr = () => finish(null);
    const timer = setTimeout(() => finish(null), 30000);
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.postMessage({ id, level, state, side, char });
  });
}

async function runAI(): Promise<void> {
  const my = gen;
  if (ui.state?.phase === 'prep' && ui.state.preparing === AI) speak(AI, 'think', { chance: 0.15 });
  while (my === gen && ui.state && ui.state.phase === 'prep' && ui.state.preparing === AI) {
    // 상대 실력에 따라 고른다 (2026-12-03). 화면이 먼저 그려지게 한 박자 쉰다. 마스터는 웹 워커에서 생각한다
    await new Promise((r) => setTimeout(r, 0));
    let a: Action;
    try {
      // 튜토리얼: 레슨은 대본대로, 졸업 판은 규칙 AI(입문). 이리스의 시험 II는 정해 둔 실력(마스터)으로
      const L = ui.tut ? LESSONS[ui.tut.li] : null;
      a = L ? (L.opp ? L.opp(ui.state) : L.level ? await think(L.level, ui.state, AI) : chooseAction(ui.state, AI)) : await think(inStage()?.level ?? ui.aiLevel, ui.state, AI);
    } catch (e) {
      // 안전망 (2026-12-14 출시 전 점검): AI가 생각하다 오류가 나도 판이 멈추지 않게 규칙 AI로 대신 둔다
      noteError('AI 생각', e);
      a = ruleOrReady(ui.state);
    }
    if (my !== gen || !ui.state || ui.state.phase !== 'prep' || ui.state.preparing !== AI) break;
    // 막힌 수가 오면 규칙 AI의 수, 그것도 막히면 준비 완료
    let res: Step;
    try {
      if (checkAction(ui.state, AI, a) !== null) a = ruleOrReady(ui.state);
      if (checkAction(ui.state, AI, a) !== null) a = { type: 'ready' };
      // 튜토리얼: 안내자가 상대의 배치를 설명하는 동안 상대는 준비 완료를 미룬다 (단추를 누르면 이어서)
      if (a.type === 'ready' && ui.tut && LESSONS[ui.tut.li].steps[ui.tut.step]?.hold) break;
      res = applyAction(ui.state, AI, a);
    } catch (e) {
      // 이 수를 두다 오류가 나면 준비 완료로 넘긴다 (2026-12-19 만든 사람: 오류가 바깥으로 새어 판이 '상대 차례'에서 멈췄다)
      noteError('AI 수', e);
      res = applyAction(ui.state, AI, { type: 'ready' });
    }
    await play(res);
  }
}
/** 규칙 AI의 수. 그것도 오류가 나면 준비 완료 */
function ruleOrReady(s: GameState): Action {
  try {
    return chooseAction(s, AI);
  } catch (e) {
    noteError('규칙 AI', e);
    return { type: 'ready' };
  }
}

// ── 튜토리얼 (2026-12-18, client/tutorial.ts) ──
const TUT_KEY = 'materials-tut';
function tutDone(): string[] {
  try {
    return JSON.parse(localStorage.getItem(TUT_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function tutCtx(): TutCtx | null {
  if (!ui.tut || !ui.state) return null;
  return { s: ui.state, sel: ui.selected, t0: ui.tut.t0, busy: ui.busy };
}
/** 저절로 넘어가는 단계를 넘긴다 (그리기 전에) */
function tutTick(): void {
  for (let k = 0; k < 10 && ui.tut && ui.screen === 'game'; k++) {
    const L = LESSONS[ui.tut.li];
    const st = L.steps[ui.tut.step];
    const c = tutCtx();
    if (!st || !c || !st.until || !st.until(c)) break;
    ui.tut.step++;
    ui.tut.t0 = c.s.turn;
  }
  // 졸업 판: 막지 않은 줄
  if (ui.tut && LESSONS[ui.tut.li].free && ui.state && !ui.busy) {
    const s = ui.state;
    tutTip('openLane', () => s.phase === 'prep' && s.preparing === ME && s.attacker === AI && s.players[AI].slots.some((u, i) => !!u && !s.players[ME].slots[i]), false);
  }
}
/** 졸업 판의 한 줄 도움말: 처음 한 번만. 띄웠으면 true */
function tutTip(id: keyof typeof TIPS, cond: () => boolean, redraw = true): boolean {
  if (!ui.tut || !LESSONS[ui.tut.li].free || LESSONS[ui.tut.li].noTips || ui.tut.tips.includes(id) || ui.tut.step === 0 || !cond()) return false;
  ui.tut.tips.push(id);
  ui.tut.tip = TIPS[id];
  if (redraw) render();
  return true;
}
/** 지금 단계에서 할 수 있는 행동인가 (막히면 안내자가 한 줄 말한다) */
function tutAllows(a: Action): boolean {
  if (!ui.tut) return true;
  const st = LESSONS[ui.tut.li].steps[ui.tut.step];
  const c = tutCtx();
  if (!st || !c || st.allow === 'free') return true;
  if (st.allow && st.allow(a, c)) return true;
  ui.err = st.block ?? (st.button ? `먼저 '${st.button}'을 눌러 주세요.` : '제가 알려 드린 것부터 해 볼까요?');
  render();
  return false;
}
function tutNext(): void {
  if (!ui.tut) return;
  const L = LESSONS[ui.tut.li];
  ui.tut.step++;
  ui.tut.t0 = ui.state?.turn ?? 0;
  ui.err = '';
  if (ui.tut.step >= L.steps.length) return tutExit(true);
  render();
  // 졸업 판의 첫 단추('시작') 뒤: 주사위를 굴리고, 상대가 먼저 공격하면 둔다
  if (tutRes) {
    const r = tutRes;
    tutRes = null;
    void runTutAI(r);
  } else if (ui.state?.phase === 'prep' && ui.state.preparing === AI && !ui.busy) void runTutAI();
}
function tutExit(done: boolean): void {
  // 이리스의 시험(졸업 판)은 이겨야 통과: 마친 것으로 적고 보상을 준다 (2026-12-20 만든 사람: '깨면 준다'). 지면 다시 도전
  if (ui.tut && done && LESSONS[ui.tut.li].free && ui.state?.winner !== ME) done = false;
  if (ui.tut && done) {
    const ids = tutDone();
    const id = LESSONS[ui.tut.li].id;
    if (!ids.includes(id)) ids.push(id);
    try {
      localStorage.setItem(TUT_KEY, JSON.stringify(ids));
    } catch {
      /* 저장이 막혀도 넘어간다 */
    }
  }
  ui.tut = null;
  tutRes = null;
  gen++;
  stageReset();
  Object.assign(ui, { busy: false, screen: 'select', overlay: 'tut', state: null, view: null, inspect: null, selected: null, err: '' });
  noticeRewards();
  render();
}
/** 마친 레슨의 보상 가운데 아직 보내지 않은 것을 메시지로 보낸다 (2026-12-20 만든 사람: 보상 팝업 말고 메시지함으로.
 *  2026-12-19부터는 보상이 생기기 전에 마친 레슨 몫도). 보낸 수 */
function postRewards(): number {
  const done = tutDone();
  // 이번에 보내기 전부터 받은 것 (예전에는 바로 받았다)
  const before = new Set(LESSONS.filter((L) => rewarded(L.id)).map((L) => L.id));
  let n = 0;
  for (const L of LESSONS) {
    if (!L.reward || !done.includes(L.id) || rewarded(L.id)) continue;
    markRewarded(L.id);
    if (post({ id: `tut-${L.id}`, title: `튜토리얼 보상 · ${L.title}`, body: '', prize: L.reward })) n++;
  }
  // 이리스의 시험 보상이 바뀌던 사이(2026-12-20)에 시험을 깬 사람 몫을 한 번 채운다:
  // 시험 I을 정수만 받았으면 신기루를, 시험 II에서 신기루를 받았으면 리벳 병정 배지를
  if (!rewarded('catchup-1220')) {
    markRewarded('catchup-1220');
    if (before.has('final') && extraOf('mirage') === 0 && post({ id: 'tut-final-mirage', title: '튜토리얼 보상 · 이리스의 시험 I', body: '', prize: { card: 'mirage' } })) n++;
    if (before.has('final2') && !myFaces().includes('rivet_soldier') && post({ id: 'tut-final2-face', title: '튜토리얼 보상 · 이리스의 시험 II', body: '', prize: { face: 'rivet_soldier' } })) n++;
  }
  return n;
}
/** 보낸 보상이 있으면 아래 알림 줄에 4초 */
function noticeRewards(): void {
  if (!postRewards()) return;
  ui.err = '튜토리얼 보상이 메시지함에 도착했습니다.';
  rewardMail();
}
/** 졸업 판의 첫 수 (주사위 포함): '시작'을 누를 때까지 미뤄 둔다 */
let tutRes: Step | null = null;
async function runTutAI(first?: Step): Promise<void> {
  const my = gen;
  ui.busy = true;
  render();
  try {
    if (first) await play(first);
    if (my !== gen) return;
    await runAI();
  } finally {
    if (my === gen) {
      ui.busy = false;
      render();
    }
  }
}
async function startLesson(i: number): Promise<void> {
  const L = LESSONS[i];
  if (!L) return;
  const my = ++gen;
  ui.sc = null;
  stageReset();
  setSeat(0);
  ui.myDeck = 'glass';
  // 상대: 레슨은 강철의 볼크, 이리스의 시험은 이리스가 유리 덱으로 직접 상대한다
  const foe = L.foe ?? { char: TUT_FOE, deck: 'steel' as const };
  ui.aiChar = foe.char;
  ui.chars = [TUT_PLAYER, foe.char];
  setStageHeroes([heroByChar(TUT_PLAYER, 'glass').art, heroByChar(foe.char, foe.deck).art]);
  ui.said = new Set();
  ui.lastTalk = [0, 0];
  ui.emote = null;
  // 졸업 판은 정식 판처럼 주사위부터 ('시작'을 누르면 굴린다)
  const res = L.free ? createGame(['glass', foe.deck], (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0, { bonus: true, diceEdge: myDiceEdge() }) : null;
  const state = res ? res.state : L.setup();
  tutRes = res;
  ui.tut = { li: i, step: 0, t0: state.turn, tips: [], tip: null };
  Object.assign(ui, { screen: 'game', mode: 'ai', state, log: [], busy: false, hl: {}, overlay: null, selected: null, inspect: null, err: '', status: '', prevView: null });
  ui.view = getView(res ? res.frames[0] : state, ME);
  rewardFlush();
  finaleStop();
  shiftWipe($app);
  render();
  // 상대가 먼저 공격하는 레슨: 상대가 먼저 놓고 나서 안내자가 말한다 (졸업 판은 '시작'을 누른 뒤)
  if (!L.free && state.preparing === AI && my === gen) await runTutAI();
}
/** 밝힐 곳: 선택자에 맞는 것을 모두 감싸는 상자 (칸 넷을 한꺼번에 밝힐 때) */
function coachBox(sel: string): { x: number; y: number; w: number; h: number } | null {
  const t = document.getElementById('table');
  const els = t ? [...t.querySelectorAll(sel)] : [];
  if (!t || !els.length) return null;
  const tr = t.getBoundingClientRect();
  const rs = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
  if (!rs.length) return null;
  const l = Math.min(...rs.map((r) => r.left)), tp = Math.min(...rs.map((r) => r.top));
  const rt = Math.max(...rs.map((r) => r.right)), bt = Math.max(...rs.map((r) => r.bottom));
  return { x: (l - tr.left) / ui.scale, y: (tp - tr.top) / ui.scale, w: (rt - l) / ui.scale, h: (bt - tp) / ui.scale };
}
/** 안내자(이리스)의 말풍선과 밝힐 곳 */
function drawCoach(): void {
  const el = document.getElementById('coach');
  if (!el) return;
  const t = ui.tut;
  if (!t || ui.screen !== 'game' || (ui.overlay && ui.overlay !== 'shuffle')) {
    el.innerHTML = '';
    return;
  }
  const L = LESSONS[t.li];
  const st = L.steps[t.step];
  let say = t.tip ?? st?.say ?? '';
  // 졸업 판의 마지막 말: 이겼는지에 따라
  if (!t.tip && L.free && st && t.step === L.steps.length - 1 && ui.state?.phase === 'over') say = ui.state.winner === ME ? `훌륭해요. 제가 졌어요. ${say}` : '이번엔 제가 이겼어요. 시험은 이겨야 통과예요. 다시 도전해 주세요.';
  if (!say || (ui.busy && !t.tip)) {
    el.innerHTML = '';
    return;
  }
  const c = tutCtx();
  // Shuffle 확인 창이 열리면 그 창의 단추를 밝힌다
  const sel = t.tip ? null : ui.overlay === 'shuffle' ? '[data-act="shuffle-go"]' : st?.focus && c ? st.focus(c) : null;
  const b = sel ? coachBox(sel) : null;
  const hole = b ? `<div class="coach-hole" style="left:${b.x - 6}px;top:${b.y - 6}px;width:${b.w + 12}px;height:${b.h + 12}px"></div>` : '';
  const tableH = (document.getElementById('table')?.offsetHeight ?? 600);
  // 말풍선은 밝힌 곳을 가리지 않게: 손(아래쪽)을 밝히면 위에, 그 밖에는 아래에 (위쪽 상대 필드는 설명에 자주 나온다)
  const low = b ? b.y + b.h / 2 > tableH * 0.62 : false;
  const btn = t.tip ? `<button class="btn primary" data-act="tut-tip">알겠어요</button>` : st?.button ? `<button class="btn primary" data-act="tut-next">${esc(st.button)}</button>` : '';
  const guide = heroByChar(TUT_GUIDE, 'glass');
  const err = ui.err && !t.tip ? `<p class="cerr">${esc(ui.err)}</p>` : '';
  el.innerHTML = `${hole}<div class="coach-bubble ${low ? 'at-top' : 'at-bottom'}" role="dialog" aria-label="안내: ${esc(guide.name)}">
    <span class="cimg${artClass(guide.art)}"><i>${esc(guide.name.slice(0, 1))}</i></span>
    <div class="ctext"><b>${esc(guide.name)}</b><p>${esc(say)}</p>${err}${btn ? `<div class="cbtn">${btn}</div>` : ''}</div>
    <button class="cexit" data-act="tut-exit" aria-label="튜토리얼 종료하기">종료하기</button>
  </div>`;
}

/** 시나리오의 단계를 시작한다: 무작위 보너스 카드 없이, 상대는 단계의 새 카드를 쥐고, 나는 빌린 카드 한 장을 쥐고 시작한다 */
async function startStage(n: number): Promise<void> {
  const st = stageOf(n);
  if (!st) return;
  const my = ++gen;
  ui.gameKey = `c${Date.now()}`;
  const lend = lendPick();
  ui.myDeck = stageDeck();
  ui.aiChar = st.foe;
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
  const res = createGame([ui.myDeck, st.deck], seed, { lists: [sortieList(ui.myDeck), stageList(st)], open: [null, st.open], lend: [lend, null], diceEdge: myDiceEdge() });
  stageReset();
  setSeat(0);
  ui.tut = null;
  ui.sc = { season: SEASON, n };
  ui.chars = [rollChar(ui.myDeck), st.foe];
  setStageHeroes([heroByChar(ui.chars[0], ui.myDeck).art, heroByChar(st.foe, st.deck).art]);
  ui.said = new Set();
  ui.lastTalk = [0, 0];
  ui.emote = null;
  Object.assign(ui, { screen: 'game', mode: 'ai', state: res.state, log: [], busy: true, hl: {}, overlay: null, selected: null, inspect: null, err: '', status: '', prevView: null });
  ui.view = getView(res.frames[0], ME);
  rewardFlush();
  finaleStop();
  shiftWipe($app);
  render();
  try {
    await play(res);
    await runAI();
  } finally {
    if (my === gen) {
      ui.busy = false;
      render();
    }
  }
}

async function startGame(): Promise<void> {
  const my = ++gen;
  ui.sc = null;
  ui.gameKey = `s${Date.now()}`;
  ui.myDeck = rollMyDeck();
  const ai = ui.aiDeck === 'random' ? rollAiDeck() : ui.aiDeck;
  // 상대 캐릭터는 그 덱의 캐릭터(정석·개성) 가운데 무작위 (2026-12-05 만든 사람: '캐릭터는 랜덤')
  ui.aiChar = rollChar(ai);
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
  // 내 덱 (2026-12-19): 그 세력에서 쓰는 내 덱이 있으면 그 카드 목록으로
  const res = createGame([ui.myDeck, ai], seed, { bonus: true, lists: [sortieList(ui.myDeck), null], diceEdge: myDiceEdge() });
  stageReset();
  setSeat(0);
  ui.chars = [rollChar(ui.myDeck), ui.aiChar];
  setStageHeroes([heroByChar(ui.chars[0], ui.myDeck).art, heroByChar(ui.aiChar, ai).art]);
  ui.said = new Set();
  ui.lastTalk = [0, 0];
  ui.emote = null;
  Object.assign(ui, { screen: 'game', mode: 'ai', state: res.state, log: [], busy: true, hl: {}, overlay: null, selected: null, inspect: null, err: '', status: '', prevView: null });
  ui.view = getView(res.frames[0], ME);
  rewardFlush();
  finaleStop();
  shiftWipe($app);
  render();
  try {
    await play(res);
    await runAI();
  } finally {
    if (my === gen) {
      ui.busy = false;
      render();
    }
  }
}

function tryAction(a: Action): void {
  if (!tutAllows(a)) return;
  const err = checkAction(ui.state!, ME, a);
  if (err) {
    ui.err = err;
    render();
    return;
  }
  if (ui.mode === 'pvp') return pvpAct(a);
  const res = applyAction(ui.state!, ME, a);
  // 별의 죽음이 나오는 행동(중력 붕괴: 카드가 나타났다가 바로 터진다, 2026-12-07)은 연출을 재생한다. 나머지 준비 행동은 바로 반영
  if (res.events.some((e) => e.t === 'starForm' || e.t === 'starDeath')) {
    ui.busy = true;
    ui.selected = null;
    ui.inspect = null;
    ui.err = '';
    sfx.card();
    render();
    const my = gen;
    void play(res).finally(() => {
      if (my !== gen) return;
      ui.busy = false;
      render();
    });
    return;
  }
  for (const ev of res.events) {
    const line = eventText(eventFor(ev, ME), getView(res.state, ME));
    if (line) ui.log.unshift(line);
  }
  myMove(res.events.map((e) => eventFor(e, ME)));
  for (const ev of res.events) if (ev.t === 'placed' && ev.kind === 'unit' && ev.defId && getDef(ev.defId).cost >= 6) speak(ME, 'bigPlay', { chance: 0.8 });
  const used = res.events.find((e) => e.t === 'used');
  ui.status = used && used.t === 'used' ? `${nameOf(used.defId)}: ${used.text}` : '';
  ui.state = res.state;
  ui.view = getView(res.state, ME);
  ui.selected = null;
  ui.inspect = null;
  ui.err = '';
  render();
}

async function doReady(): Promise<void> {
  if (!canAct()) return;
  if (!tutAllows({ type: 'ready' })) return;
  // 졸업 판: 낼 수 있는 카드를 두고 준비 완료하면 한 번만 알려 준다
  if (tutTip('unusedCost', () => ui.state!.players[ME].hand.some((h) => playable(h.uid)))) return;
  if (ui.mode === 'pvp') return pvpAct({ type: 'ready' });
  ui.busy = true;
  ui.selected = null;
  ui.inspect = null;
  ui.err = '';
  render();
  const my = gen;
  try {
    await play(applyAction(ui.state!, ME, { type: 'ready' }));
    await runAI();
  } finally {
    if (my === gen) {
      ui.busy = false;
      render();
    }
  }
}

function pickTarget(t: Target, insp: Inspect): void {
  if (ui.selected !== null && canAct() && t.slot !== undefined && ui.state!.players[ME].hand.find((h) => h.uid === ui.selected)?.defId === 'dm_transit') {
    // 성간 이동: 첫 번째 누름은 옮길 유닛을 고른다. 고른 유닛을 다시 누르면 취소
    if (ui.moveFrom === t.slot) {
      ui.moveFrom = null;
      return render();
    }
    if (ui.moveFrom === null) {
      const a = actionFor(t);
      const err = a ? checkAction(ui.state!, ME, a) : '내 유닛에만 쓸 수 있다';
      if (!err) {
        ui.moveFrom = t.slot;
        ui.inspect = { kind: 'hand', uid: ui.selected };
        return render();
      }
      ui.err = err;
    }
  }
  if (ui.selected !== null && canAct()) {
    const a = actionFor(t);
    if (a) {
      const err = checkAction(ui.state!, ME, a);
      if (!err) return tryAction(a);
      ui.err = err;
    }
  }
  ui.inspect = looking(insp) ? null : insp;
  render();
}

// 초대 코드 칸: 그리지 않고 값만 기억한다 (다시 그리면 칸이 새로 생겨 글자가 끊긴다)
$app.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (!el.matches?.('.codein')) return;
  const v = cleanCode(el.value);
  if (v !== el.value) el.value = v;
  if (el.matches('.hostin')) ui.hostCode = v;
  else ui.code = v;
});
/** 숫자 패드 한 번 누르기: 들어가기 칸에 숫자를 더하거나(4글자가 차 있으면 새로 시작) 하나 지운다 */
function kpPress(k: string): void {
  const cur = ui.code;
  ui.code = k === 'del' ? cur.slice(0, -1) : /^[1-9]$/.test(k) ? (cur.length >= 4 ? k : cur + k) : cur;
  sfx.tick();
  render();
}
// 키보드가 있는 기기 (컴퓨터): 숫자·지우기·Enter를 숫자 패드처럼
document.addEventListener('keydown', (e) => {
  if (ui.overlay !== 'code') return;
  if (/^[1-9]$/.test(e.key)) kpPress(e.key);
  else if (e.key === 'Backspace') kpPress('del');
  else if (e.key === 'Enter') codeGo();
  else return;
  e.preventDefault();
});

// 덱 이름을 쓰는 동안 초안을 담아 둔다: 카드를 넣고 빼며 창을 다시 그려도 쓰던 이름이 남게
$app.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'dk-name') {
    ui.deckName = t.value;
    // 덱 틀의 표지에 적힌 이름도 쓰는 대로 따라 바뀐다 (다시 그리면 입력 칸의 자리를 잃으니 글만 바꾼다)
    const tag = document.querySelector('.tr-cover .dk-plate');
    if (tag) tag.textContent = t.value.trim() || '\u00a0';
  }
});
// 아이폰은 click보다 touchend에서 소리를 더 잘 깨운다
$app.addEventListener('touchend', unlockSound, { passive: true });
// 덱 틀의 카드를 길게 누르면 크게 본다 (한 번 누르면 바로 옮겨지므로 설명은 길게 눌러서, 2027-01-01)
let holdTimer = 0;
let holdFired = false;
let holdSwallow = 0;
let holdAt: [number, number] | null = null;
const holdOff = (): void => window.clearTimeout(holdTimer);
$app.addEventListener('pointerdown', (e) => {
  holdOff();
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-hold]');
  if (!el) return;
  holdAt = [e.clientX, e.clientY];
  const id = el.dataset.hold!;
  holdTimer = window.setTimeout(() => {
    holdFired = true;
    markSeen([id]);
    // 누른 채로 창이 뜨면 아이폰이 손가락 밑의 글자를 고르려 든다: 골라진 것을 지운다 (글자는 애초에 고를 수 없게 해 두었다, style.css)
    window.getSelection?.()?.removeAllRanges();
    ui.deckZoom = id;
    sfx.turn();
    render();
  }, 430);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const)
  $app.addEventListener(ev, () => {
    holdOff();
    // 길게 눌러 크게 본 뒤 손을 떼며 나는 누름 하나만 넘긴다 (바로 뒤따르는 것만: 그 뒤의 누름은 살린다)
    if (holdFired) holdSwallow = Date.now() + 150;
    holdFired = false;
  });
$app.addEventListener('pointermove', (e) => {
  if (holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 12) holdOff();
});
$app.addEventListener('contextmenu', (e) => {
  if ((e.target as HTMLElement).closest('[data-hold]')) e.preventDefault();
});
$app.addEventListener('click', (e) => {
  unlockSound();
  // 길게 눌러 카드를 크게 본 직후에 손을 떼며 나는 누름은 넘긴다
  if (Date.now() < holdSwallow) {
    holdSwallow = 0;
    return;
  }
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  // 덱 보관함의 펼쳐진 덱 목록은 아무것도 없는 곳을 눌러도 접힌다
  if (!el && ui.rndOpen) {
    ui.rndOpen = '';
    render();
    return;
  }
  // 아직 날아오는 카드의 진짜 카드는 투명하다: 보이지 않는 것을 고르게 하지 않는다 (글쇠로 눌러도)
  if (!el || el.matches('.hcard.inair')) return;
  shiftPress(el, e, ui.scale);
  const was = pressState();
  clicked(el);
  pressed(el, was);
});
// 아이폰은 touchstart를 듣는 곳이 있어야 눌린 모양(:active)을 보여 준다
document.addEventListener('touchstart', () => {}, { passive: true });

// ── 단추 소리 (2026-12-26 만든 사람: 효과 고치기 셋째) ──
// 단추마다 정하지 않고, 눌러서 무슨 일이 일어났는지로 고른다. 새 단추도 저절로 같은 규칙을 따른다
//   도장(봉인 · 확정) stamp / 창 열기 open · 닫기 shut · 쪽 넘기기 turn / 카드 집기 pick · 내려놓기 put /
//   고르는 것 tick / 안 되는 것 nope / 그 밖 tap. 화면이 바뀌는 소리는 render()에서, 놓은 카드의 소리는 닿을 때 (client/motion.ts)
const pressState = () => ({ screen: ui.screen, win: ui.overlay, page: sheetPage(), ask: !!ui.ask, state: ui.state, insp: ui.inspect ? JSON.stringify(ui.inspect) : '', sel: ui.selected, code: ui.codeMsg, err: ui.err, money: JSON.stringify(wallet()) });
/** 무엇을 확정하는 단추 */
const SEALING = new Set(['deck-save', 'name-save', 'q-accept', 'q-get', 'mail-get', 'mail-all', 'tut-start', 'shuffle-go']);
/** 제 소리가 따로 있는 단추 */
const OWN_SOUND = new Set(['draw-go', 'kp', 'emote', 'tray-in', 'tray-out', 'tray-cover', 'room-pick']);
function pressed(el: HTMLElement, was: ReturnType<typeof pressState>): void {
  const act = el.dataset.act!;
  const card = act === 'hand' || act === 'slot' || act === 'land' || act === 'tactic';
  if (!card) shiftRelease(el);
  if (OWN_SOUND.has(act)) return;
  const now = pressState();
  const fail = act === 'q-get' ? '' : now.err !== was.err || card ? now.err : now.code !== was.code ? now.code : '';
  if (fail) return sfx.nope();
  if (el.matches('.seal') || SEALING.has(act) || now.money !== was.money) return sfx.stamp();
  if (now.screen !== was.screen || (card && now.state !== was.state)) return;
  if (now.ask !== was.ask) return now.ask ? sfx.open() : sfx.shut();
  if (now.win !== was.win) return !was.win ? sfx.open() : !now.win ? sfx.shut() : sfx.turn();
  if (now.page !== was.page) return sfx.turn();
  if (now.insp !== was.insp || now.sel !== was.sel) return now.insp || now.sel !== null ? sfx.pick() : sfx.put();
  if (el.matches('[aria-pressed], .opt, .dtab, .dcard') || /^(face-pick|speed|speed-set|deck-tab|rnd-set)$/.test(act)) return sfx.tick();
  sfx.tap();
}

function clicked(el: HTMLElement): void {
  const act = el.dataset.act;
  if (act === 'ask-no' || act === 'ask-yes') {
    const run = act === 'ask-yes' ? ui.ask?.run : undefined;
    ui.ask = null;
    render();
    run?.();
    return;
  }
  if (ui.emote !== null && act !== 'portrait' && act !== 'emote' && act !== 'mute') ui.emote = null;
  // 덱 보관함의 무작위: 덱을 고르는 상자. 상자를 누르면 목록이 펼쳐지고(다시 누르면 접힌다), 덱을 누르면 그 세력에서 쓸 덱으로 정해져 저장된다.
  // 다른 곳을 누르면 접힌다 (아무것도 없는 곳을 눌렀을 때는 아래 click에서)
  if (act === 'rnd-open') { ui.rndOpen = ui.rndOpen === el.dataset.id ? '' : el.dataset.id!; render(); return; }
  if (act === 'rnd-set') {
    const [b, id = ''] = el.dataset.id!.split(':');
    setRandomDeck(b, id);
    ui.rndOpen = '';
    render();
    return;
  }
  ui.rndOpen = '';
  if (act === 'rotate-ok') { ui.rotateOk = true; fit(); return; }
  if (act === 'pick-my') { ui.pick = el.dataset.id!; if (ui.pick !== 'random') ui.myDeck = ui.pick; render(); return; }
  // 출전 덱 화면: 선반의 덱을 누르면 그 덱이 출전 덱이 되고 오른쪽에 펼쳐진다 (한 번 눌러 고르기. 쓸 수 없는 덱은 펼쳐지기만 한다).
  // 빈 자리를 누르면 그 세력의 기본 덱을 복사해 새 덱을 만들고 바로 고친다
  if (act === 'room-pick') {
    const [b, id = ''] = el.dataset.id!.split(':');
    const before = ui.pick === 'random' ? 'random' : `${ui.pick}:${activeDeck(ui.pick)?.id ?? ''}`;
    Object.assign(ui, { deckView: b, deckList: id, deckZoom: null, err: '' });
    // 쓸 수 없는 내 덱은 출전 덱이 되지 못한다: 바로 고치러 간다
    const d = id ? findDeck(id) : undefined;
    if (d && deckIssues(b, d.cards).length) {
      deckAct('deck-edit', '');
      return;
    }
    roomSortie();
    render();
    if (before !== el.dataset.id) {
      sfx.stamp();
      roomFly(before);
    }
    return;
  }
  if (act === 'room-new') {
    // 빈 묶음: 지금 출전 덱을 복사해 새 덱을 만들고 덱 틀을 연다. 그 세력의 내 덱이 가득하면 한 줄로 알린다
    const fac = ui.pick === 'random' ? ui.myDeck : ui.pick;
    if (decksFull()) {
      ui.err = DECKS_FULL_MSG;
      render();
      return;
    }
    Object.assign(ui, { deckView: fac, deckList: ui.pick === 'random' ? '' : (activeDeck(fac)?.id ?? ''), deckZoom: null, err: '' });
    deckAct('deck-new', '');
    return;
  }
  if (act === 'pick-ai') { ui.aiDeck = el.dataset.id!; render(); return; }
  if ((act?.startsWith('deck-') || act?.startsWith('tray-')) && deckAct(act, el.dataset.id ?? '')) return;
  if (act === 'deck-zoom') { Object.assign(ui, { deckZoom: el.dataset.id!, overlay: 'deck' }); render(); return; }
  // 크게 보던 카드를 닫는다: 덱 틀에서 왔으면 덱 틀로, 출전 덱 화면에서 왔으면 창을 닫고 그 화면으로
  if (act === 'deck-back') { ui.deckZoom = null; if (!ui.deckEdit) ui.overlay = null; render(); return; }
  if (act === 'pick-level') { ui.aiLevel = el.dataset.id as AiLevel; render(); return; }
  if (act === 'again' && ui.mode === 'pvp') { pvpRematch(); return; }
  if (act === 'play') { ui.overlay = 'play'; render(); return; }
  if (act === 'play-go') { ui.overlay = null; void startGame(); return; }
  if (act === 'again' && inStage()) { void startStage(ui.sc!.n); return; }
  if (act === 'start' || act === 'again') { void startGame(); return; }
  if (act === 'pvp-create' || act === 'code') { battleSheet(); return; }
  if (act === 'battle-host') { battleHost(); return; }
  if (act === 'kp') { kpPress(el.dataset.k ?? ''); return; }
  if (act === 'code-go') { codeGo(); return; }
  if (act === 'pvp-join') { pvpJoin(); return; }
  if (act === 'pvp-cancel') { pvpLeave(); return; }
  if (act === 'dice-go') { const d = ui.dice; if (d && !d.rolling) { ui.dice = null; d.done(); } return; }
  if (act === 'rules' || act === 'log') { ui.overlay = act; render(); return; }
  if (act === 'zoom') { ui.inspect = { kind: 'card', id: el.dataset.id! }; ui.overlay = null; render(); return; }
  if (act === 'discard') { ui.discardSide = Number(el.dataset.side) as Side; ui.overlay = 'discard'; render(); return; }
  if (act === 'close') { ui.overlay = ui.state?.phase === 'over' ? 'over' : null; render(); return; }
  if (act === 'draw-open') { ui.overlay = 'draw'; render(); return; }
  if (act === 'draw-go') { void drawGo(); return; }
  if (act === 'close-insp') { ui.inspect = null; ui.selected = null; render(); return; }
  if (act === 'insp-item' && ui.inspect) { ui.inspect = { kind: 'card', id: el.dataset.id!, back: ui.inspect }; render(); return; }
  if (act === 'insp-back' && ui.inspect?.kind === 'card' && ui.inspect.back) { ui.inspect = ui.inspect.back; render(); return; }
  if (act === 'full') { toggleFullscreen(); return; }
  if (act === 'menu') { ui.overlay = 'menu'; render(); return; }
  if (act === 'speed-set') { ui.speed = Number(el.dataset.n); render(); return; }
  if (act === 'menu-select' && ui.mode === 'pvp') {
    if (ui.state?.phase === 'prep') ask('지금 나가면 기권으로 집니다. 나갈까요?', pvpLeave);
    else pvpLeave();
    return;
  }
  if (act === 'tut-list') { ui.overlay = 'tut'; render(); return; }
  // ── 첫 화면 (2026-12-20) ──
  if (act === 'home') { ui.screen = 'select'; ui.err = ''; render(); return; }
  if (act === 'deck-room') {
    Object.assign(ui, { screen: 'decks', err: '', deckEdit: null });
    roomSync();
    render();
    return;
  }
  if (act === 'scenario' || act === 'sc-list') {
    // 결과 창에서 오면 판을 걷고 지도로 간다. 처음 깬 단계가 있으면 지도 아래에 한 줄로 알린다
    const first = ui.sc?.first && ui.screen === 'game';
    // 마지막 단계를 처음 깨고 돌아오는 길이면 지도에서 별들이 다시 떠오른다
    const ending = !!first && ui.sc?.n === scNow().stages.length;
    if (ui.screen === 'game') { gen++; stageReset(); Object.assign(ui, { busy: false, state: null, inspect: null, sc: null }); }
    if (diving) { clearTimeout(diving); diving = 0; }
    // 마지막 단계를 처음 깼으면 지도보다 먼저 맺는 장면이 열린다. 맺는 장면에서 지도로 가면 별들이 다시 떠오른다
    if (ending && scNow().ending) {
      Object.assign(ui, { screen: 'scene', overlay: null, scEnd: true, scView: scNow().stages.length, scZoom: null, scLend: null, scLine: 0, scTold: '', err: '' });
      render();
      return;
    }
    const fromEnd = ui.scEnd && ui.screen === 'scene';
    Object.assign(ui, { screen: 'map', overlay: null, scZoom: null, scEnd: false, mapFx: '', mapRise: fromEnd, err: first ? '보상이 메시지함에 도착했습니다.' : '' });
    render();
    return;
  }
  if (act === 'sc-stage') {
    const n = Number(el.dataset.i);
    if (!stageOf(n) || !(clearedStages(SEASON).includes(n) || nextStage(SEASON) === n)) return;
    const open = (): void => {
      diving = 0;
      if (ui.screen !== 'map') return;
      Object.assign(ui, { screen: 'scene', overlay: null, scEnd: false, scView: n, scZoom: null, scLend: null, scDeck: rollMyDeck(), scLine: 0, scTold: '', err: '' });
      render();
    };
    // 지도에서 누른 단계로 당겨 들어간 뒤 장면이 열린다 (움직임을 줄인 기기에서는 바로)
    const map = document.querySelector<HTMLElement>('.scmap');
    const at = MAP_AT[n - 1];
    if (diving) return;
    if (map && at && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      map.style.setProperty('--zx', `${at[0] + 160}px`);
      map.style.setProperty('--zy', `${at[1] + 90}px`);
      map.classList.add('dive');
      el.classList.add('picked');
      sfx.tick();
      diving = window.setTimeout(open, 430);
    } else open();
    return;
  }
  if (act === 'sc-end') {
    // 시즌을 다 깬 지도에서 맺는 장면을 다시 본다
    if (!seasonDone(SEASON) || !scNow().ending) return;
    Object.assign(ui, { screen: 'scene', overlay: null, scEnd: true, scView: scNow().stages.length, scZoom: null, scLend: null, scLine: 0, scTold: '', err: '' });
    render();
    return;
  }
  if (act === 'sc-zoom') { Object.assign(ui, { scZoom: el.dataset.id!, overlay: 'sczoom' }); render(); return; }
  if (act === 'sc-lend') { const id = el.dataset.id!; ui.scLend = lendPick() === id ? '' : id; render(); return; }
  if (act === 'sc-next') {
    // 다음 말로 (마지막 말에서는 그대로)
    const n = sceneCount();
    if (ui.scLine < n - 1) {
      ui.scLine += 1;
      sfx.tick();
      render();
    }
    return;
  }
  if (act === 'sc-go') { void startStage(ui.scView); return; }
  // ── 재료 상점 (2027-01-02) ──
  if (act === 'shop') { Object.assign(ui, { screen: 'shop', overlay: null, shopPick: null, err: '' }); render(); return; }
  if (act === 'shop-tab') { Object.assign(ui, { shopTab: el.dataset.id!, err: '' }); render(); return; }
  if (act === 'shop-pick') { Object.assign(ui, { shopPick: el.dataset.id!, overlay: 'shop', err: '' }); render(); return; }
  if (act === 'shop-buy') {
    const id = el.dataset.id!;
    const it = shopItem(id);
    if (!it || !buy(id)) return;
    // 창을 닫고, 지갑의 은화가 산 카드로 날아간다
    Object.assign(ui, { overlay: null, shopPick: null, err: `「${it.def.name}」 한 장을 샀습니다. 덱 보관함에서 덱에 넣을 수 있습니다.` });
    rewardSpend(it.price, `#board .shop .sp-item[data-id="${id}"] .sp-card`, ui.scale);
    render();
    return;
  }
  if (act === 'mail-open') { ui.mailNew = mails().filter((m) => !isRead(m.id)).map((m) => m.id); readAll(); Object.assign(ui, { mailMsg: '', overlay: 'mail' }); render(); return; }
  if (act === 'mail-get') { const from = rewardSource(el.closest('li'), ui.scale); const p = claim(el.dataset.id!); if (p) { ui.mailMsg = prizeLine(p); gain(p, from); } render(); return; }
  if (act === 'mail-all') {
    // 줄마다 차례로 날아간다
    let n = 0;
    for (const m of mails()) {
      if (!m.prize || isGot(m.id)) continue;
      const from = rewardSource(document.querySelector(`#ov [data-act="mail-get"][data-id="${m.id}"]`)?.closest('li') ?? null, ui.scale);
      const p = claim(m.id);
      if (p) gain(p, from, n++ * 240);
    }
    if (n) ui.mailMsg = `선물 ${n}개를 받았습니다.`;
    render();
    return;
  }
  if (act === 'q-accept') { ui.mailMsg = acceptQuest(el.dataset.id!) ?? '퀘스트를 수락했습니다. 첫 화면에 쪽지로 붙습니다.'; render(); return; }
  if (act === 'q-decline') { declineQuest(el.dataset.id!); render(); return; }
  if (act === 'q-cancel') { const id = el.dataset.id!; ask('이 퀘스트를 취소할까요?\n취소한 퀘스트는 다시 수행할 수 없습니다.', () => { cancelQuest(id); render(); }); return; }
  if (act === 'q-get') {
    const slip = el.closest<HTMLElement>('.hm-pp');
    const from = rewardSource(slip, ui.scale);
    const p = finishQuest(el.dataset.id!);
    if (p) {
      ui.err = `퀘스트 완료 · ${prizeText(p)}을(를) 받았습니다.`;
      rewardSlip(slip, ui.scale);
      gain(p, from, 240);
    }
    render();
    return;
  }
  if (act === 'face-open') { ui.overlay = 'face'; render(); return; }
  if (act === 'face-pick') { setFace(el.dataset.id!); render(); return; }
  if (act === 'name-open') { ui.overlay = 'name'; render(); document.getElementById('nm-in')?.focus(); return; }
  if (act === 'name-save') { setName((document.getElementById('nm-in') as HTMLInputElement | null)?.value ?? ''); ui.overlay = null; render(); return; }
  if (act === 'tut-start') {
    // 판 도중 튜토리얼로 가면 그 판은 기권패로 끝나고 이어 하기로 남기지 않는다 (2026-12-18 만든 사람, 외부 리뷰 MAT-02:
    // 전에는 레슨을 나가며 저장본이 지워지고, 친구 대전은 서버에서 계속 시간이 흘렀다)
    const i = Number(el.dataset.i);
    if (ui.screen === 'game' && !ui.tut && ui.state && ui.state.phase !== 'over') {
      ask('튜토리얼로 가면 지금 판은 기권패로 끝납니다. 갈까요?', () => {
        if (ui.mode === 'pvp') pvpLeave();
        dropSave();
        void startLesson(i);
      });
      return;
    }
    void startLesson(i);
    return;
  }
  if (act === 'tut-next') { tutNext(); return; }
  if (act === 'tut-tip') { if (ui.tut) ui.tut.tip = null; render(); return; }
  if (act === 'tut-exit') { tutExit(false); return; }
  if (act === 'menu-select') { ui.tut = null; ui.sc = null; gen++; stageReset(); ui.busy = false; ui.screen = 'select'; ui.overlay = null; ui.state = null; ui.inspect = null; render(); return; }
  if (act === 'speed') { ui.speed = SPEEDS[(SPEEDS.indexOf(ui.speed) + 1) % SPEEDS.length]; render(); return; }
  if (act === 'sound') { setSound(!soundOn()); render(); return; }
  if (act === 'err-copy') { void copyErrors(); return; }
  if (act === 'update-check') {
    const f = materialsUpdate();
    if (!f) return;
    updMsg = '확인하는 중…';
    render();
    f(true).then((r) => {
      updMsg = UPD_MSG[r] ?? '';
      render();
    });
    return;
  }
  if (act === 'ready') { void doReady(); return; }
  if (act === 'portrait') { const sd = Number(el.dataset.side) as Side; ui.emote = ui.emote === sd ? null : sd; render(); return; }
  if (act === 'emote') {
    const key = el.dataset.key as LineKey;
    ui.emote = null;
    render();
    if (Date.now() - ui.lastTalk[ME] < 1800) return;
    speak(ME, key, { force: true });
    // 혼자 하기: 상대 지휘관의 자동 답은 내 화면이 정한다. 친구 대전: 상대 화면이 받아서 정해 보낸다 (hearTalk)
    if (ui.mode !== 'pvp') autoReply(ME, key);
    return;
  }
  if (act === 'mute') { ui.oppMuted = !ui.oppMuted; ui.emote = null; document.querySelectorAll('.bubble.opp').forEach((b) => b.remove()); render(); return; }
  if (act === 'shuffle') { if (canAct() && tutAllows({ type: 'shuffle' })) { ui.overlay = 'shuffle'; render(); } return; }
  if (act === 'shuffle-go') { ui.overlay = null; if (canAct()) tryAction({ type: 'shuffle' }); return; }
  if (!ui.view) return;
  ui.err = '';
  if (act === 'hand') {
    const uid = Number(el.dataset.uid);
    // 같은 카드를 다시 누르면 상세 페이지가 닫힌다. 낼 수 없을 때(상대 차례 등)도 (2026-12-18 만든 사람: 전에는 계속 열려 있었다)
    const shown = ui.inspect?.kind === 'hand' && ui.inspect.uid === uid;
    if (canAct()) ui.selected = ui.selected === uid ? null : uid;
    const open = canAct() ? ui.selected === uid : !shown;
    ui.inspect = open ? { kind: 'hand', uid } : null;
    render();
    return;
  }
  if (act === 'slot') {
    const side = Number(el.dataset.side) as Side;
    const slot = Number(el.dataset.slot);
    return pickTarget(side === ME ? { slot } : { enemy: slot }, { kind: 'slot', side, slot });
  }
  if (act === 'land') {
    const i = Number(el.dataset.i);
    return pickTarget({ land: i }, { kind: 'land', i });
  }
  if (act === 'tactic') {
    const side = Number(el.dataset.side) as Side;
    const i = Number(el.dataset.i);
    return pickTarget(side === ME ? { tactic: i } : {}, { kind: 'tactic', side, i });
  }
}

// ── 친구 대전 (2026-12-04, 1단계: 초대 링크로 들어가는 실시간 대전) ──
// 판은 서버가 쥔다. 화면은 행동을 보내고, 서버가 보내는 걸음(사건 + 사건마다의 화면 + 가린 상태)을 차례로 재생한다.
// 내 손으로 놓은 카드는 재생 없이 바로 그리고, 상대의 수와 전투는 혼자 하기에서 AI의 수를 보여 주듯 재생한다.
/** 대전 서버 주소 (Render 무료, 싱가포르. docs/pvp.md). 시험: 주소 뒤에 ?server=ws://localhost:8787 */
const PVP_DEFAULT = 'wss://materials-pvp.onrender.com';
/** 초대 링크가 여는 웹앱 주소 (githack·로컬에서 열었으면 그 주소를 쓴다) */
const APP_URL = 'https://raw.githack.com/yoonjl-svg/lemasters/claude/beautiful-turing-jn0gdb/claude/webapp/index.html';
const PVP_KEY = 'materials-pvp';

const pvp = {
  phase: null as null | 'waiting' | 'join' | 'connecting' | 'playing',
  /** 상대 이름 (서버가 알려 준다. 멀티플레이 상대별 전적) */
  foe: '',
  net: null as Net | null,
  server: '',
  code: '',
  token: '',
  seat: 0 as Side,
  link: '',
  msg: '',
  /** 상대가 이어져 있나 */
  peer: true,
  /** 상대가 끊긴 때 (0 = 이어져 있음). 15초 넘게 끊겨 있어야 알린다 (2026-12-16 만든 사람: 5초 → 15초) */
  peerDownAt: 0,
  /** 지금 준비하는 쪽의 시계 (서버 시각 기준, skew = 서버 − 내 시계) */
  clock: null as null | { seat: Side; deadline: number | null; skew: number },
  over: null as null | { winner: Side; reason: string },
  want: [false, false] as [boolean, boolean],
  queue: [] as StepMsg[],
  running: false,
  /** 다 재생한 걸음 / 받은 걸음 번호 */
  doneN: 0,
  recvN: 0,
  /** Battle 창에서 들어갔다 (거절되면 창으로 돌아간다) */
  fromSheet: false,
  /** 끊긴 사이 놓친 걸음이 있어 재생이 끝나면 덮어쓸 상태 */
  pendingSnap: null as null | Extract<ServerMsg, { t: 'snapshot' }>,
};

/** 상대 연결 상태를 바꾼다. 끊기면 15초 뒤에 한 번 더 그려 그때도 끊겨 있으면 알린다 */
const PEER_GRACE_MS = 15_000;
function pvpPeer(up: boolean): void {
  if (up) {
    pvp.peer = true;
    pvp.peerDownAt = 0;
    return;
  }
  if (!pvp.peer) return;
  pvp.peer = false;
  pvp.peerDownAt = Date.now();
  setTimeout(() => {
    if (!pvp.peer) render();
  }, PEER_GRACE_MS + 50);
}
/** 상대가 끊겼다고 알릴 때인가 (잠깐 끊겼다 이어진 것은 넘긴다) */
const peerGone = (): boolean => !pvp.peer && Date.now() - pvp.peerDownAt >= PEER_GRACE_MS;

function pvpServer(): string {
  const q = new URLSearchParams(location.search).get('server');
  return q || (window as unknown as { __MATERIALS_PVP__?: string }).__MATERIALS_PVP__ || PVP_DEFAULT;
}

function setSeat(seat: Side): void {
  ME = seat;
  AI = other(seat);
  ui.discardSide = ME;
  setStageMe(seat);
}

function inviteLink(code: string): string {
  // 운영 서버: 서버의 초대 안내 페이지 (iOS 앱이 있으면 앱으로, 없으면 웹 게임으로. server/links.ts)
  if (!new URLSearchParams(location.search).get('server') && pvp.server === PVP_DEFAULT) return `${PVP_DEFAULT.replace(/^ws/, 'http')}/m/${code}`;
  // 시험 서버(?server=…): 지금 연 주소로
  const here = /(^|\.)githack\.com$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) && location.protocol.startsWith('http');
  const base = here ? location.origin + location.pathname : APP_URL;
  const q = new URLSearchParams(location.search).get('server');
  return `${base}${q ? `?server=${encodeURIComponent(q)}` : ''}#m=${code}`;
}

function pvpSave(): void {
  try {
    localStorage.setItem(PVP_KEY, JSON.stringify({ server: pvp.server, code: pvp.code, token: pvp.token, at: Date.now() }));
  } catch {
    /* 저장소를 못 쓰면 새로 고칠 때 이어 하지 못할 뿐 */
  }
}
function pvpForget(): void {
  try {
    localStorage.removeItem(PVP_KEY);
  } catch {
    /* 그대로 */
  }
}

/** 무료 서버는 15분 동안 아무도 없으면 잠든다. 대전 화면에 들어서는 때에 미리 깨워 둔다 (깨는 데 1분쯤) */
let pvpWoke = 0;
function pvpWake(): void {
  const server = pvp.server || pvpServer();
  if (!server || Date.now() - pvpWoke < 5 * 60_000) return;
  pvpWoke = Date.now();
  const http = server.replace(/^ws(s?):/, 'http$1:').replace(/\/+$/, '');
  fetch(`${http}/health`, { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
}

/** 이어지지 않은 채 몇 초가 지나면 서버가 깨는 중이라고 알린다 */
function pvpSlowNote(): void {
  const n = pvp.net;
  setTimeout(() => {
    if (pvp.net !== n || !n || n.up || !pvp.phase) return;
    pvp.msg = '대전 서버를 깨우는 중입니다. 처음에는 1분쯤 걸릴 수 있습니다.';
    render();
  }, 4000);
}

function pvpConnect(): boolean {
  if (pvp.net) return true;
  pvp.server = pvp.server || pvpServer();
  if (!pvp.server) {
    ui.err = '대전 서버가 아직 준비되지 않았습니다.';
    render();
    return false;
  }
  pvp.net = new Net(
    pvp.server,
    pvpReceive,
    () => {
      // 다시 이어지면 같은 자리로 돌아간다
      if (pvp.token) pvp.net!.send({ t: 'resume', code: pvp.code, token: pvp.token });
      if (pvp.phase === 'playing') {
        pvp.msg = '';
        render();
      }
    },
    () => {
      if (pvp.phase === 'playing') {
        pvp.msg = '서버와 연결이 끊겨 다시 잇는 중입니다…';
        render();
      }
    },
  );
  pvp.net.open();
  return true;
}

/** 친구와 대전: 지금 고른 덱으로 방장이 정한 코드의 방을 만든다 (초대 링크도 받는다) */
function pvpCreate(code?: string): void {
  Object.assign(pvp, { code: '', token: '', link: '', msg: '방을 만드는 중…', over: null, want: [false, false], fromSheet: true, peer: true, peerDownAt: 0 });
  if (!pvpConnect()) return;
  pvp.phase = 'waiting';
  ui.screen = 'pvp';
  ui.err = '';
  ui.myDeck = rollMyDeck();
  pvp.net!.send({ t: 'create', deck: ui.myDeck, ...listMsg(), ...(code ? { code } : {}), name: myName(), luck: hasDiceLuck() });
  pvpSlowNote();
  render();
}

/** 초대 링크로 열었다: 덱을 고르고 들어간다 */
function pvpJoinScreen(code: string): void {
  Object.assign(pvp, { phase: 'join', code, msg: '', over: null, fromSheet: false, peer: true, peerDownAt: 0 });
  ui.screen = 'pvp';
  pvpWake();
  render();
}
function pvpJoin(): void {
  if (!pvpConnect()) return;
  pvp.phase = 'connecting';
  pvp.msg = '들어가는 중…';
  ui.myDeck = rollMyDeck();
  pvp.net!.send({ t: 'join', code: pvp.code, deck: ui.myDeck, ...listMsg(), name: myName(), luck: hasDiceLuck() });
  pvpSlowNote();
  render();
}

function pvpLeave(): void {
  pvp.net?.send({ t: 'leave' });
  // 나가는 말이 서버에 닿을 틈을 주고 닫는다
  const n = pvp.net;
  setTimeout(() => n?.close(), 300);
  pvp.net = null;
  pvpForget();
  Object.assign(pvp, { phase: null, code: '', token: '', link: '', msg: '', clock: null, over: null, queue: [], pendingSnap: null, fromSheet: false, peer: true, peerDownAt: 0 });
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    /* 그대로 */
  }
  stageReset();
  setSeat(0);
  Object.assign(ui, { screen: 'select', mode: 'ai', overlay: null, state: null, view: null, inspect: null, selected: null, busy: false });
  render();
}

function pvpRematch(): void {
  pvp.want[ME] = true;
  pvp.net?.send({ t: 'rematch' });
  render();
}

// ── 초대 코드로 들어가기 (2026-12-04): 초대 링크는 Safari로 열린다. 홈 화면 앱에서는 코드를 붙여넣어 들어간다 ──
const cleanCode = (t: string) => t.replace(/[^0-9]/g, '').slice(0, 4);
/** 방 코드: 1~9 숫자 4글자 */
const makeRoomCode = () => Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 9)).join('');
/** Battle 창 열기: 만들 방의 코드는 말로 알려 주기 쉬운 네 자리 숫자로 저절로 정한다 */
function battleSheet(msg = ''): void {
  if (!pvpServer() && !pvp.server) {
    ui.err = '대전 서버가 아직 준비되지 않았습니다.';
    render();
    return;
  }
  // 열 때마다 새 숫자 4글자. 방장은 코드를 고칠 수 없으니 거절돼 돌아와도 새로 뽑는다
  // 숫자 패드에 0이 없으니 1~9로만 (2026-12-13 만든 사람)
  ui.hostCode = makeRoomCode();
  Object.assign(ui, { overlay: 'code', codeMsg: msg });
  render();
}
function battleHost(): void {
  const code = cleanCode(ui.hostCode);
  if (code.length !== 4) {
    ui.codeMsg = '코드는 숫자 4글자입니다.';
    render();
    return;
  }
  Object.assign(ui, { overlay: null, codeMsg: '' });
  pvpCreate(code);
}
/** 창에서 만들거나 들어가다 서버가 거절했다: 창으로 돌아가 까닭을 보인다 */
function pvpBackToSheet(msg: string): void {
  const n = pvp.net;
  pvp.net = null;
  n?.close();
  pvpForget();
  Object.assign(pvp, { phase: null, code: '', token: '', link: '', msg: '', fromSheet: false });
  Object.assign(ui, { screen: 'select', mode: 'ai' });
  battleSheet(msg);
}
/** 창에서 들어가기: 덱 고르기 화면에서 고른 덱으로 바로 들어간다 */
function codeGo(): void {
  const code = cleanCode(ui.code);
  if (code.length !== 4) {
    ui.codeMsg = '코드는 숫자 4글자입니다.';
    render();
    return;
  }
  Object.assign(ui, { overlay: null, code: '', codeMsg: '' });
  pvpOpenInvite(code);
  if (pvp.phase !== 'join') return;
  pvp.fromSheet = true;
  pvpJoin();
}

/** 판이 열렸다 (다시 하기도) */
function pvpStart(seat: Side, decks: [string, string], step: StepMsg, chars?: [string, string]): void {
  setSeat(seat);
  stageReset();
  ui.chars = chars ?? ['', ''];
  setStageHeroes([heroByChar(ui.chars[0], decks[0]).art, heroByChar(ui.chars[1], decks[1]).art]);
  pvp.phase = 'playing';
  pvp.fromSheet = false;
  pvp.over = null;
  pvp.want = [false, false];
  pvp.msg = '';
  pvp.queue = [];
  pvp.doneN = pvp.recvN = step.n - 1;
  ui.said = new Set();
  ui.lastTalk = [0, 0];
  ui.emote = null;
  ui.myDeck = decks[seat];
  Object.assign(ui, { screen: 'game', mode: 'pvp', state: step.state, log: [], busy: true, hl: {}, overlay: null, selected: null, inspect: null, err: '', status: '', prevView: null });
  ui.view = step.views[0] ?? getView(step.state, ME);
  rewardFlush();
  finaleStop();
  shiftWipe($app);
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    /* 그대로 */
  }
  render();
  pvpEnqueue(step);
}

function pvpEnqueue(step: StepMsg): void {
  pvp.recvN = Math.max(pvp.recvN, step.n);
  pvp.queue.push(step);
  if (!pvp.running) void pvpDrain();
}

/** 받은 걸음을 차례로: 내 손으로 놓은 카드는 바로 그리고, 상대의 수·전투·시간 초과로 대신 둔 준비 완료는 재생한다 */
async function pvpDrain(): Promise<void> {
  pvp.running = true;
  ui.busy = true;
  try {
    while (pvp.queue.length) {
      const st = pvp.queue.shift()!;
      if (st.by === ME && st.kind !== 'ready' && !st.auto) pvpInstant(st);
      else await play({ events: st.events, frames: [], state: st.state, views: st.views });
      pvp.doneN = st.n;
      if (pvp.pendingSnap) pvpApplySnapshot(pvp.pendingSnap);
    }
  } finally {
    pvp.running = false;
    ui.busy = false;
    if (ui.state?.phase === 'over' && pvp.over) ui.overlay = 'over';
    render();
    pvpIdle();
  }
}

/** 내가 놓은 카드: 혼자 하기의 tryAction처럼 바로 그린다 */
function pvpInstant(st: StepMsg): void {
  const v = st.views[st.views.length - 1] ?? getView(st.state, ME);
  for (const ev of st.events) {
    const line = eventText(ev, v);
    if (line) ui.log.unshift(line);
  }
  for (const ev of st.events) if (ev.t === 'placed' && ev.kind === 'unit' && ev.defId && getDef(ev.defId).cost >= 6) speak(ME, 'bigPlay', { chance: 0.8 });
  const used = st.events.find((e) => e.t === 'used');
  ui.status = used && used.t === 'used' ? `${nameOf(used.defId)}: ${used.text}` : '';
  ui.state = st.state;
  ui.view = v;
  ui.selected = null;
  ui.inspect = null;
  ui.err = '';
  myMove(st.events);
}

/** 다 재생했고 내 차례면 서버에 알린다 (그때부터 내 준비 시간이 간다) */
function pvpIdle(): void {
  if (ui.mode === 'pvp' && ui.state?.phase === 'prep' && ui.state.preparing === ME && !pvp.queue.length) pvp.net?.send({ t: 'idle', n: pvp.recvN });
}

function pvpAct(a: Action): void {
  ui.busy = true;
  ui.selected = null;
  ui.inspect = null;
  ui.err = '';
  render();
  pvp.net?.send({ t: 'act', action: a });
}

function pvpApplySnapshot(m: Extract<ServerMsg, { t: 'snapshot' }>): void {
  pvp.pendingSnap = null;
  if (!m.state || !m.decks) return;
  setSeat(m.seat);
  ui.chars = m.chars ?? ['', ''];
  if (m.names) pvp.foe = m.names[m.seat === 0 ? 1 : 0];
  setStageHeroes([heroByChar(ui.chars[0], m.decks[0]).art, heroByChar(ui.chars[1], m.decks[1]).art]);
  pvp.queue = [];
  pvp.doneN = pvp.recvN = m.n;
  Object.assign(ui, { screen: 'game', mode: 'pvp', state: m.state, selected: null, inspect: null, hl: {} });
  ui.view = getView(m.state, ME);
  ui.myDeck = m.decks[m.seat];
  if (m.state.phase === 'over') {
    pvp.over = { winner: m.state.winner ?? ME, reason: m.reason ?? 'life' };
    ui.overlay = 'over';
  }
}

function pvpReceive(m: ServerMsg): void {
  switch (m.t) {
    case 'created':
      Object.assign(pvp, { code: m.code, token: m.token, seat: m.seat, link: inviteLink(m.code), msg: '' });
      pvpSave();
      render();
      return;
    case 'joined':
      Object.assign(pvp, { code: m.code, token: m.token, seat: m.seat });
      pvpSave();
      return;
    case 'start':
      // 판이 시작되는 때는 두 사람 모두 이어져 있다. 서버는 들어온 사람에게 따로 알리지 않으므로 여기서 되돌린다
      // (2026-12-16 만든 사람: 멀쩡히 이어졌는데 '상대 연결이 끊겼습니다'가 자주 떴다 → 지난 판에 상대가 나가 꺼진 표시가 새 판까지 남았다)
      pvpPeer(true);
      pvp.foe = m.names?.[m.seat === 0 ? 1 : 0] ?? '';
      pvpStart(m.seat, m.decks, m.step, m.chars);
      return;
    case 'step':
      if (ui.mode !== 'pvp') return;
      pvpEnqueue(m);
      return;
    case 'snapshot':
      pvpPeer(m.peer);
      pvp.want = m.rematch;
      if (m.status === 'waiting') {
        Object.assign(pvp, { phase: 'waiting', link: inviteLink(pvp.code), msg: '' });
        ui.screen = 'pvp';
        render();
        return;
      }
      pvp.phase = 'playing';
      // 놓친 걸음이 없으면 그대로 이어 간다. 있으면 (재생 중이면 끝난 뒤에) 서버의 상태로 덮어쓴다
      if (ui.mode === 'pvp' && ui.state && m.n <= pvp.recvN) {
        // 보낸 수가 서버에 닿기 전에 끊겼으면 같은 번호로 돌아온다. 재생 중이 아니면 잠금을 풀어 다시 둘 수 있게 (2026-12-18 외부 리뷰 MAT-06)
        if (!pvp.running) ui.busy = false;
        render();
        return;
      }
      if (pvp.running) pvp.pendingSnap = m;
      else {
        pvpApplySnapshot(m);
        render();
        pvpIdle();
      }
      return;
    case 'clock':
      pvp.clock = { seat: m.seat, deadline: m.deadline, skew: m.now - Date.now() };
      render();
      return;
    case 'peer':
      pvpPeer(m.connected);
      render();
      return;
    case 'over':
      pvp.over = { winner: m.winner, reason: m.reason };
      // 멀티플레이 기록 (2026-12-20). 다시 이어져 같은 끝을 또 받아도 한 번만 센다
      recordMulti(`${pvp.code}:${pvp.recvN}`, m.winner === ME, pvp.foe);
      pvp.clock = null;
      if (!pvp.running) ui.overlay = 'over';
      render();
      return;
    case 'rematch':
      pvp.want = m.want;
      render();
      return;
    case 'talk':
      hearTalk(m.key, m.i, m.re === true);
      return;
    case 'error':
      if (m.code === 'act') {
        // 서버가 거절한 행동 (화면의 상태가 어긋났을 때): 이유를 보이고 다시 둘 수 있게
        ui.err = m.msg;
        ui.busy = pvp.running;
        render();
        return;
      }
      // Battle 창에서 만들거나 들어가다 거절됐다 (쓰는 중인 코드, 없는 방 등), 또는 기다리던 코드가 15분이 지나 만료됐다: 창으로
      if (m.code === 'expired' && pvp.phase === 'waiting') {
        pvpBackToSheet(m.msg);
        return;
      }
      if (pvp.fromSheet && (pvp.phase === 'join' || pvp.phase === 'connecting' || (pvp.phase === 'waiting' && !pvp.code))) {
        pvpBackToSheet(m.msg);
        return;
      }
      if (pvp.phase === 'join' || pvp.phase === 'connecting') {
        pvp.phase = 'join';
        pvp.msg = m.msg;
        render();
        return;
      }
      // 이어 할 판이 없다 (서버가 다시 켜졌거나 판이 지워졌다)
      if (m.code === 'gone') {
        // 두던 판이 서버에 없다: 대개 서버가 다시 켜진 것이다 (서버는 판을 메모리에만 둔다)
        const wasPlaying = pvp.phase === 'playing';
        pvpLeave();
        ui.err = wasPlaying ? '서버가 다시 켜져 진행 중이던 대전이 끊겼습니다.' : '이어 할 대전이 없습니다.';
        render();
      }
      return;
    case 'pong':
      return;
  }
}

/** 준비 시간과 상대 연결 상태 (명령 칸 아래) */
function pvpClockHtml(): string {
  if (ui.mode !== 'pvp') return '';
  const note = peerGone() ? '<p class="pnote">상대 연결이 끊겼습니다. 2분 안에 돌아오지 않으면 기권입니다.</p>' : pvp.msg ? `<p class="pnote">${esc(pvp.msg)}</p>` : '';
  const c = pvp.clock;
  if (!c || c.deadline === null || ui.state?.phase !== 'prep') return note;
  const left = Math.max(0, Math.ceil((c.deadline - (Date.now() + c.skew)) / 1000));
  return `<p class="pclock${c.seat === ME ? ' me' : ''}${left <= 15 ? ' low' : ''}" data-deadline="${c.deadline - c.skew}" data-mine="${c.seat === ME ? 1 : 0}">${c.seat === ME ? '남은 시간' : '상대 준비'} <b>${left}</b>초</p>${note}`;
}
// 시계 글자만 1초마다 고친다 (판 전체를 다시 그리지 않는다)
setInterval(() => {
  const el = document.querySelector<HTMLElement>('.pclock');
  if (!el) return;
  const left = Math.max(0, Math.ceil((Number(el.dataset.deadline) - Date.now()) / 1000));
  const b = el.querySelector('b');
  if (b) b.textContent = String(left);
  el.classList.toggle('low', left <= 15);
}, 1000);

/** 친구 대전 화면: 초대 링크 기다리기 · 링크로 들어가기 */
function pvpHtml(): string {
  if (pvp.phase === 'join' || pvp.phase === 'connecting') {
    return `<div class="select pvp-join">
      <header class="title"><h1 class="logo">${TITLE_SVG}</h1><p>친구가 대전에 초대했습니다 · 코드 <b class="pc">${esc(pvp.code)}</b><br>쓸 덱을 고르고 들어가세요.</p>${pvp.msg ? `<p class="snote" role="status">${esc(pvp.msg)}</p>` : ''}</header>
      ${deckGrid()}
      <div class="sel-foot pvp-foot">
        <button class="tool" data-act="pvp-cancel">그만두기</button>
        <button class="seal go en dfd" data-act="pvp-join" aria-label="Battle: 대전에 들어가기" ${pvp.phase === 'connecting' ? 'disabled' : ''}><span class="w">${pvp.phase === 'connecting' ? '…' : 'Battle'}</span></button>
      </div>
    </div>`;
  }
  const ready = !!pvp.code;
  return `<div class="pvp"><div class="pcard" role="dialog" aria-label="Battle">
    <h2>Battle</h2>${ORN}
    <p class="pdeck">내 덱 <b>{${esc(myDeckLabel(ui.myDeck))}}</b></p>
    ${ready ? `<p class="pcode" aria-label="방 코드 ${esc(pvp.code)}">${esc(pvp.code)}</p>
    <p class="pmsg">${pvp.msg ? esc(pvp.msg) : '대전 상대가 코드를 넣고 입장하면 게임이 시작됩니다.<br>생성된 코드는 15분간 유지됩니다.'}</p>
    <p class="pwait"><i></i>기다리는 중</p>` : `<p class="pmsg">${esc(pvp.msg || '방을 만드는 중…')}</p>`}
    <div class="pbtns"><button class="btn" data-act="pvp-cancel">그만두기</button></div>
  </div></div>`;
}

/** 친구 대전이 끝났을 때: 결과와 까닭, 한 판 더 */
/**
 * 내 기록 (2026-12-20 만든 사람: 첫 화면의 전적은 빼고 배지를 누르면 뜨는 창으로).
 * 배지 고르기, 그 아래 좌우 2단으로 싱글플레이(덱마다 · AI 상대마다)와 멀티플레이(상대 이름마다) (2026-12-20 만든 사람)
 */
function recordsBody(): string {
  const t = stats();
  const pct = (r: WL) => (r.won + r.lost ? `${Math.round((r.won / (r.won + r.lost)) * 100)}%` : '—');
  const wl = (r: WL) => `${r.won}승 ${r.lost}패`;
  const rows = (m: Record<string, WL>, label: (k: string) => { name: string; art: string }) => {
    const li = Object.entries(m)
      .sort((a, b) => b[1].won + b[1].lost - (a[1].won + a[1].lost))
      .map(([k, r]) => {
        const x = label(k);
        return `<li><span class="rc-ic${x.art ? artClass(x.art) : ''}">${x.art ? '' : esc([...x.name][0] ?? '')}</span><b>${esc(x.name)}</b><span>${wl(r)}</span><em>${pct(r)}</em></li>`;
      })
      .join('');
    return li ? `<ul class="rc-list">${li}</ul>` : '<p class="fine">아직 둔 판이 없습니다.</p>';
  };
  const deckOf = (id: string) => ({ name: deckName(id), art: ALL_DECKS.find((d) => d.id === id)?.apex ?? '' });
  const charOf = (id: string) => {
    const h = heroByChar(id);
    return { name: h.name, art: h.art };
  };
  const head = (title: string, r: WL) => `<h3 class="rc-h">${title}<span>${wl(r)} · ${pct(r)}</span></h3>`;
  const faces = myFaces()
    .map((id) => `<button class="fc-one${myFace() === id ? ' on' : ''}" data-act="face-pick" data-id="${id}" aria-pressed="${myFace() === id}"><span class="fc-img${artClass(id)}"></span><small>${esc(getDef(id).name)}</small>${FACE_PERK[id] ? `<small class="fc-perk">(${FACE_PERK[id]})</small>` : ''}</button>`)
    .join('');
  return `<section class="rc-sec"><h3 class="rc-h">배지<span>획득할 때마다 부가 효과가 열립니다.</span></h3><div class="fc-grid">${faces}</div></section>
    <div class="rc-sec rc-two"><section>${head('싱글플레이', t.single)}<h4>덱</h4>${rows(t.byDeck, deckOf)}<h4>AI 상대</h4>${rows(t.byChar, charOf)}</section><section>${head('멀티플레이', t.multi)}<h4>상대</h4>${rows(t.vs, (k) => ({ name: k === '?' ? '이름 모름' : k, art: '' }))}</section></div>`;
}

/** 묻는 창: 다른 창 위에 뜬다. 휴대폰 기본 확인 상자(confirm) 대신. 글의 줄바꿈(\n)은 그대로 */
function askHtml(): string {
  if (!ui.ask) return '';
  return `<div class="ov ask"><div class="sheet ask" role="alertdialog" aria-label="${esc(ui.ask.msg)}"><p class="ask-msg">${esc(ui.ask.msg).replace(/\n/g, '<br>')}</p><div class="sfoot"><button class="btn" data-act="ask-no">${esc(ui.ask.no)}</button><button class="btn primary" data-act="ask-yes">${esc(ui.ask.yes)}</button></div></div></div>`;
}
function ask(msg: string, run: () => void, yes = '예', no = '아니요'): void {
  ui.ask = { msg, run, yes, no };
  render();
}

function pvpOverHtml(v: GameView): string {
  const win = v.winner === ME;
  const r = pvp.over?.reason ?? 'life';
  const why =
    r === 'forfeit' ? (win ? '상대가 기권했습니다.' : '기권했습니다.') : r === 'left' ? (win ? '상대가 돌아오지 않았습니다.' : '연결이 끊긴 채 시간이 지났습니다.') : r === 'timeout' ? (win ? '상대가 시간을 세 번 넘겼습니다.' : '시간을 세 번 넘겼습니다.') : '';
  const mine = pvp.want[ME];
  const theirs = pvp.want[AI];
  const again = mine ? '<button class="btn primary" disabled>상대를 기다리는 중</button>' : `<button class="btn primary" data-act="again">${theirs ? '한 판 더 (상대가 원함)' : '한 판 더'}</button>`;
  return `<div class="ov ${win ? 'won' : 'lost'}"><div class="sheet over" role="dialog" aria-label="${win ? '승리' : '패배'}">
      <p class="result ${win ? 'win' : 'lose'}">${win ? '승리' : '패배'}</p>${ORN}
      <div class="sbody"><p class="rline">${v.turn}턴 · 내 라이프 ${Math.max(0, v.players[ME].life)} · 상대 라이프 ${Math.max(0, v.players[AI].life)}</p>${why ? `<p class="rline">${esc(why)}</p>` : ''}${!pvp.peer ? '<p class="rline">상대가 나갔습니다.</p>' : ''}</div>
      <div class="sfoot"><button class="btn" data-act="log">기록</button><button class="btn" data-act="menu-select">나가기</button>${pvp.peer ? again : ''}</div></div><i class="ov-light"></i></div>`;
}

/** 초대 링크에서 방 코드: …#m=코드, https://서버/m/코드, materials://join/코드 */
function inviteCodeOf(url: string): string | null {
  const m = /(?:[#&]m=|\/m\/|join\/)([0-9]{4})(?![A-Za-z0-9])/.exec(url);
  return m ? m[1].toUpperCase() : null;
}

/** 이미 열린 게임에서 초대 링크로 들어왔다: 하던 대전 중이 아니면 들어가기 화면으로 */
function pvpOpenInvite(code: string): void {
  introStop();
  if (ui.mode === 'pvp' && ui.state?.phase === 'prep') return;
  if (pvp.net) {
    pvp.net.close();
    pvp.net = null;
  }
  Object.assign(pvp, { token: '', server: '' });
  pvpForget();
  pvpJoinScreen(code);
}

// 이미 열린 게임에서 초대 링크를 누르면 주소의 #m=… 부분만 바뀐다 (페이지가 새로 열리지 않는다)
window.addEventListener('hashchange', () => {
  const code = inviteCodeOf(location.hash);
  if (code) pvpOpenInvite(code);
});

// ── iOS 앱 (Capacitor, 2026-12-04): 초대 링크(materials://join/코드, 유니버설 링크 https://서버/m/코드)로 열리면 ──
interface CapAppPlugin {
  addListener(ev: 'appUrlOpen', fn: (e: { url: string }) => void): unknown;
  getLaunchUrl(): Promise<{ url?: string } | undefined>;
}
const CAP = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { App?: CapAppPlugin } } }).Capacitor;
/** iOS 앱 안에서 도는가 (웹·웹앱이면 false) */
const NATIVE = !!CAP?.isNativePlatform?.();
if (NATIVE) {
  // 켜져 있던 앱이 링크로 앞에 나왔다
  CAP?.Plugins?.App?.addListener('appUrlOpen', (e) => {
    const code = inviteCodeOf(e.url);
    if (code) pvpOpenInvite(code);
  });
}
/** 꺼져 있던 앱이 링크로 켜졌다 */
async function nativeLaunchInvite(): Promise<string | null> {
  if (!NATIVE) return null;
  try {
    const r = await CAP?.Plugins?.App?.getLaunchUrl();
    return r?.url ? inviteCodeOf(r.url) : null;
  } catch {
    return null;
  }
}

/** 첫 화면에서: 초대 링크로 열었거나, 하던 대전이 있으면 그리로 */
function pvpBoot(): boolean {
  const code = inviteCodeOf(location.hash);
  if (code) {
    pvpJoinScreen(code);
    return true;
  }
  let saved: { server?: string; code?: string; token?: string; at?: number } = {};
  try {
    saved = JSON.parse(localStorage.getItem(PVP_KEY) ?? '{}');
  } catch {
    /* 없음 */
  }
  if (!saved.code || !saved.token || !saved.server || Date.now() - (saved.at ?? 0) > 3 * 3600_000) return false;
  Object.assign(pvp, { server: saved.server, code: saved.code, token: saved.token, phase: 'playing', msg: '대전에 다시 들어가는 중…' });
  ui.screen = 'pvp';
  pvpConnect();
  render();
  return true;
}

// ── 시작 (새로고침해도 진행 중인 판을 이어서) ──
interface HotApi {
  snapshot?: (fn: () => unknown) => void;
  ready?: (fn: (data: unknown) => void) => void;
  data?: unknown;
}
const hot = (window as unknown as { claude?: { hot?: HotApi } }).claude?.hot;
const snap = () => ({ v: 3, gameKey: ui.gameKey, myDeck: ui.pick, aiDeck: ui.aiDeck, aiChar: ui.aiChar, myChar: ui.chars[ME], aiLevel: ui.aiLevel, sc: ui.sc ? { season: ui.sc.season, n: ui.sc.n } : null, state: ui.busy ? null : ui.state, log: ui.log.slice(0, 60) });
hot?.snapshot?.(snap);

// 웹앱(내려받거나 홈 화면에 설치한 판)에는 공유 페이지의 저장 장치가 없다. 기기에 저장해 앱을 닫았다 열어도 이어 한다.
const SAVE_KEY = 'materials-save';
let saveReady = false;
/** 이어 하기 저장본에서 판을 지운다 (기권하고 나갈 때) */
function dropSave(): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...snap(), state: null, log: [] }));
  } catch {
    /* 저장소를 못 쓰면 그대로 */
  }
}
function persist(): void {
  try {
    // 모듈이 다 읽히기 전에 그려도 오류가 나지 않게 검사까지 try 안에서
    if (!saveReady || hot || ui.busy || ui.mode === 'pvp' || ui.tut) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(snap()));
  } catch {
    /* 저장소를 못 쓰면 이어 하기만 안 된다 */
  }
}
function loadSave(): unknown {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** 저장된 판이 지금 버전에서 열리는지: 모든 카드가 있고 화면용 정보를 만들 수 있어야 한다 */
function savedStateOk(st: GameState): boolean {
  try {
    for (const m of JSON.stringify(st).matchAll(/"defId":"([^"]+)"/g)) getDef(m[1]);
    for (const p of st.players) if (p.bonus) getDef(p.bonus);
    getView(st, ME);
    return true;
  } catch {
    return false;
  }
}

/** 인트로가 끝났다: 첫 화면을 그린다. 영상 속 타이틀이 그 자리에서 첫 화면의 제자리로 올라간다 */
function introHome(from: Landing | null): void {
  noticeRewards();
  render();
  shiftEnter(from, ui.scale);
}
function boot(data: unknown, fresh = false): void {
  try {
  } catch {
    /* 저장소를 못 쓰면 첫째 시안 */
  }
  const d = (data ?? {}) as { v?: number; gameKey?: string; myDeck?: string; aiDeck?: string; aiChar?: string; myChar?: string; aiLevel?: string; sc?: { season: number; n: number } | null; state?: GameState | null; log?: string[] };
  const known = (id?: string) => !!id && (id === 'random' || DECKS.some((x) => x.id === id));
  if (known(d.myDeck)) {
    ui.pick = d.myDeck!;
    if (d.myDeck !== 'random') ui.myDeck = d.myDeck!;
  }
  if (known(d.aiDeck)) ui.aiDeck = d.aiDeck!;
  if (d.aiLevel === 'intro' || d.aiLevel === 'basic' || d.aiLevel === 'master') ui.aiLevel = d.aiLevel;
  // 전술 칸이 생기기 전(v3 이전)에 저장된 판은 이어 하지 않는다.
  // 버전이 바뀌어 지금은 없는 카드가 든 판도 이어 하지 않는다 (2026-12-03: 일회용이 든 판을 열면 화면이 갈색으로 멈췄다)
  if (d.v === 3 && d.state && d.state.phase === 'prep' && !savedStateOk(d.state)) {
    ui.err = '게임 버전이 바뀌어 이전 판을 이어 할 수 없습니다. 새 판을 시작해 주세요.';
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* 저장소를 못 쓰면 그대로 */
    }
  } else if (d.v === 3 && d.state && d.state.phase === 'prep') {
    ui.screen = 'game';
    ui.state = d.state;
    // 시나리오의 단계를 두던 판이면 그 단계로 이어 한다 (상대의 실력, 깼을 때의 보상)
    ui.sc = d.sc && d.sc.season === SEASON && stageOf(d.sc.n) ? { season: SEASON, n: d.sc.n } : null;
    ui.gameKey = d.gameKey || `r${Date.now()}`;
    ui.myDeck = d.state.players[ME].deckId;
    const aiDeck = d.state.players[AI].deckId;
    ui.aiChar = d.aiChar && characterById(d.aiChar)?.deck === aiDeck ? d.aiChar : (charactersOf(aiDeck)[0]?.id ?? '');
    ui.chars = [d.myChar && characterById(d.myChar)?.deck === ui.myDeck ? d.myChar : rollChar(ui.myDeck), ui.aiChar];
    setStageHeroes([heroByChar(ui.chars[0], ui.myDeck).art, heroByChar(ui.aiChar, aiDeck).art]);
    ui.view = getView(d.state, ME);
    ui.log = d.log ?? [];
    ui.status = d.state.preparing === ME ? '이어서 하기 · 내 차례' : '';
    render();
    if (d.state.preparing === AI) {
      ui.busy = true;
      void runAI().then(() => {
        ui.busy = false;
        render();
      });
    }
    return;
  }
  if (fresh && ui.screen === 'select' && !ui.err && introWanted()) {
    introPlay({ soundOn, upright: () => document.getElementById('rotate')?.hidden !== false, home: introHome });
    render();
    return;
  }
  noticeRewards();
  render();
}
injectArtStyles();
// 글꼴이 늦게 들어오거나 바뀌면 이름 띠를 다시 맞춘다
document.fonts?.addEventListener?.('loadingdone', () => {
  const t = document.getElementById('table');
  if (t) fitNames(t);
});
saveReady = true;
if (!pvpBoot()) {
  // 새로 연 것만 인트로를 튼다 (공유 페이지가 새 판으로 바뀌며 이어진 것은 data가 있다)
  if (hot?.ready) hot.ready((d: unknown) => boot(d, !(d as { v?: number } | null)?.v));
  else boot(hot?.data ?? loadSave(), !(hot?.data as { v?: number } | null)?.v);
  // iOS 앱이 초대 링크로 켜졌으면 들어가기 화면으로
  void nativeLaunchInvite().then((code) => code && pvpOpenInvite(code));
}
