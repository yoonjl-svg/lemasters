// 시제품 화면. 규칙은 전부 engine에 있고, 여기서는 보여주고 입력만 받는다.
import './style.css';
import { artClass, injectArtStyles } from './art';
import {
  DECKS,
  KEYWORD_TEXT,
  RULES,
  applyAction,
  checkAction,
  chooseAction,
  createGame,
  eventFor,
  getDef,
  getView,
  unitStats,
  type Action,
  type CardDef,
  type GameEvent,
  type GameState,
  type GameView,
  type Side,
  type SpellDef,
  type StepResult,
  type TerrainDef,
  type UnitDef,
  type UnitRef,
  type UnitView,
} from '../engine';

const ME: Side = 0;
const AI: Side = 1;
const $app = document.getElementById('app')!;

type Hl = { terrain?: number; refs?: UnitRef[] };
type InfoT = { kind: 'hand'; uid: number } | { kind: 'slot'; side: Side; slot: number } | { kind: 'terrain'; i: number } | null;
type Overlay = null | 'rules' | 'log' | 'over' | 'dice' | 'card';

const ui = {
  screen: 'select' as 'select' | 'game',
  myDeck: 'iron',
  aiDeck: 'random',
  state: null as GameState | null,
  view: null as GameView | null,
  selected: null as number | null,
  info: null as InfoT,
  busy: false,
  speed: 1,
  hl: {} as Hl,
  status: '',
  err: '',
  log: [] as string[],
  overlay: null as Overlay,
  dice: null as null | { rolls: [number, number][]; attacker: Side; rolling: boolean; done: () => void },
  zoom: null as string | null,
};

const TERRAIN_SHORT: Record<string, string> = {
  plain: '효과 없음',
  forge: '장비 공+1',
  wall: '인간 방+1',
  highland: '동전+1',
  forest: '엘프·늑대 공+1',
  fullmoon: '늑대 공+2',
  fog: '흡혈·나가 방+1',
  waterside: '나가 공방+1',
};
const KIND_LABEL = { unit: '유닛', item: '장비', spell: '마법', terrain: '지형' } as const;
const CIRCLED = ['①', '②', '③', '④', '⑤'];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const nameOf = (id: string | null) => (id ? getDef(id).name : '뒷면 카드');
const who = (side: Side) => (side === ME ? '나' : '상대');
const deckName = (id: string) => DECKS.find((d) => d.id === id)?.name ?? id;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const canAct = () => !!ui.state && !ui.busy && ui.state.phase === 'prep' && ui.state.preparing === ME;

// ── 카드 설명 ──
function cardText(d: CardDef): string {
  if (d.kind === 'unit') return `공${d.atk} 방${d.def} 체${d.hp}`;
  if (d.kind === 'item') {
    const parts = [d.atk && `공+${d.atk}`, d.def && `방+${d.def}`, d.hp && `체+${d.hp}`, d.coins && `동전+${d.coins}`].filter(Boolean);
    return parts.join(' ');
  }
  if (d.kind === 'spell') return d.text;
  return d.text;
}

function describeDef(d: CardDef, withHead = true): string {
  const head = !withHead ? '' : `<b>${esc(d.name)}</b> · ${KIND_LABEL[d.kind]}${d.faction !== '중립' ? ` · ${d.faction}` : ''} · 비용 ${d.cost}`;
  if (d.kind === 'unit') {
    const kws = d.keywords
      .map((k) => `<span class="kw">${k}${k === '깨짐' && d.shatter ? `(${d.shatter})` : ''}</span> ${KEYWORD_TEXT[k]}`)
      .join('<br>');
    const top = withHead ? `${head} · ${d.race}<br>공격 ${d.atk} · 방어 ${d.def} · 체력 ${d.hp} · 동전 ${d.coins}개` : '';
    return [top, kws, d.flavor ? esc(d.flavor) : ''].filter(Boolean).join('<br>') || '특별한 능력이 없다.';
  }
  if (d.kind === 'item') return `${head}${withHead ? '<br>' : ''}${cardText(d)}. 내 유닛에 붙이면 앞면으로 보인다. 유닛이 쓰러지면 함께 잃는다.`;
  if (d.kind === 'spell') return `${head}${withHead ? '<br>' : ''}${esc(d.text)}<br>내 유닛에 뒷면으로 붙인다. 그 유닛이 결투에 나설 때 열린다.`;
  return `${head}${withHead ? '<br>' : ''}${esc(d.text)}<br>중립이거나 내가 장악한 땅에 덮어쓴다. 그 땅에서 싸우는 양쪽 모두에게 적용된다.`;
}

function unitInstOf(u: UnitView) {
  return { uid: u.uid, defId: u.defId!, owner: u.owner, hp: u.hp ?? 0, items: u.items.map((d) => ({ uid: 0, defId: d })), spell: null, revealed: true };
}

function describeUnit(u: UnitView): string {
  const items = u.items.length ? `장비: ${u.items.map((i) => esc(nameOf(i))).join(', ')}` : '';
  if (u.hidden) {
    return `<b>뒷면 카드</b> · 결투에 나설 때 정체가 드러난다.${items ? '<br>' + items : ''}${u.hasSpell ? '<br>마법이 하나 붙어 있다.' : ''}`;
  }
  const d = getDef(u.defId!) as UnitDef;
  const st = unitStats(unitInstOf(u), null);
  const now = `지금: 공격 ${st.atk} · 방어 ${st.def} · 체력 ${u.hp}/${u.maxHp} · 동전 ${st.coins}개`;
  const sp = u.spellDefId ? `붙인 마법: ${esc(nameOf(u.spellDefId))}` : u.hasSpell ? '마법이 하나 붙어 있다.' : '';
  const fd = u.faceDown ? '아직 상대에게 뒷면으로 보인다.' : '';
  return [describeDef(d), now, items, sp, fd].filter(Boolean).join('<br>');
}

function infoDefId(v: GameView): string | null {
  const t = ui.info;
  if (t?.kind === 'hand') return v.players[ME].hand?.find((h) => h.uid === t.uid)?.defId ?? null;
  if (t?.kind === 'slot') return v.players[t.side].slots[t.slot]?.defId ?? null;
  return null;
}

function infoHtml(v: GameView): string {
  const id = infoDefId(v);
  const body = infoBody(v);
  if (!id) return body;
  return `<button class="zoom${artClass(id)} f-${getDef(id).faction}" data-act="zoom" data-id="${id}" aria-label="크게 보기"><span>크게</span></button>${body}`;
}

function infoBody(v: GameView): string {
  const t = ui.info;
  if (t?.kind === 'hand') {
    const c = v.players[ME].hand?.find((h) => h.uid === t.uid);
    if (c) {
      const d = getDef(c.defId);
      const where = { unit: '내 빈 칸', item: '내 유닛', spell: '마법이 없는 내 유닛', terrain: '중립이거나 내 땅' }[d.kind];
      let hint = '';
      if (ui.selected === c.uid) {
        const any = [0, 1, 2, 3, 4].some((i) => isTarget({ slot: i }) || isTarget({ terrain: i }));
        const why = d.cost > v.players[ME].souls ? '소울이 모자라요.' : d.kind === 'unit' ? '빈 칸이 없어요.' : d.kind === 'terrain' ? '덮어쓸 수 있는 땅이 없어요.' : '먼저 유닛을 놓아야 해요.';
        hint = any ? `<br><b>→ 금색으로 표시된 ${where}을(를) 누르세요.</b>` : `<br><b>지금은 놓을 곳이 없어요. ${why}</b>`;
      }
      return describeDef(d) + hint;
    }
  }
  if (t?.kind === 'slot') {
    const u = v.players[t.side].slots[t.slot];
    if (u) return describeUnit(u);
    return `${who(t.side)}의 ${t.slot + 1}번 칸 · 비어 있음. 왼쪽 칸부터 차례로 결투에 나선다.`;
  }
  if (t?.kind === 'terrain') {
    const tr = v.terrains[t.i];
    const d = getDef(tr.defId) as TerrainDef;
    const owner = tr.controller === null ? '아직 주인이 없다' : `${who(tr.controller)}의 땅 (매 턴 소울 +1)`;
    return `<b>${CIRCLED[t.i]} ${esc(d.name)}</b> · ${esc(d.text)}<br>${owner}. ${t.i + 1}번째 결투가 여기서 벌어진다.`;
  }
  if (canAct()) return '손패에서 카드를 누르면 설명이 나오고, 놓을 곳이 금색으로 표시돼요. 다 놓았으면 ‘준비 완료’.';
  return '카드나 땅을 누르면 설명이 나와요.';
}

// ── 놓을 곳 ──
function actionFor(target: { slot?: number; terrain?: number }): Action | null {
  if (ui.selected === null || !ui.state) return null;
  const c = ui.state.players[ME].hand.find((h) => h.uid === ui.selected);
  if (!c) return null;
  const d = getDef(c.defId);
  if (target.slot !== undefined) {
    if (d.kind === 'unit') return { type: 'summon', card: c.uid, slot: target.slot };
    if (d.kind === 'item') return { type: 'equip', card: c.uid, slot: target.slot };
    if (d.kind === 'spell') return { type: 'spell', card: c.uid, slot: target.slot };
  }
  if (target.terrain !== undefined && d.kind === 'terrain') return { type: 'terrain', card: c.uid, index: target.terrain };
  return null;
}
function isTarget(target: { slot?: number; terrain?: number }): boolean {
  if (!canAct()) return false;
  const a = actionFor(target);
  return !!a && checkAction(ui.state!, ME, a) === null;
}

// ── 그리기 ──
function render(): void {
  if (ui.screen === 'select') {
    $app.innerHTML = selectHtml();
    return;
  }
  if (!$app.querySelector('.game')) {
    $app.innerHTML = '<div class="game"><div id="board"></div><div id="fx"></div><div id="ov"></div></div>';
  }
  const v = ui.view!;
  document.getElementById('board')!.innerHTML = boardHtml(v);
  document.getElementById('ov')!.innerHTML = overlayHtml(v);
}

function selectHtml(): string {
  const deckBtn = (act: string, id: string, on: boolean) => {
    const d = DECKS.find((x) => x.id === id)!;
    const units = d.cards
      .map(([cid]) => getDef(cid))
      .filter((c) => c.kind === 'unit')
      .slice(0, 3)
      .map((c) => c.name)
      .join(', ');
    const hero = d.cards.map(([cid]) => getDef(cid)).find((c) => c.kind === 'unit' && (c as UnitDef).race === '드래곤');
    return `<button class="deck f-${d.faction}${on ? ' on' : ''}" data-act="${act}" data-id="${id}"><div class="band${artClass(hero?.id)}"><span>${esc(d.name)}</span></div><p>${esc(d.pitch)}<br><small>${esc(units)} …</small></p></button>`;
  };
  return `<div class="select">
    <h1>카드 전투 시제품</h1>
    <p class="lead">연전 · 공유 지형 · 공수 교대. 임시 덱으로 AI와 한 판 해 보는 시험판이에요.</p>
    <h3>내 덱</h3>
    <div class="decks">${DECKS.map((d) => deckBtn('pick-my', d.id, ui.myDeck === d.id)).join('')}</div>
    <h3>상대 덱</h3>
    <div class="pills">${[{ id: 'random', name: '무작위' }, ...DECKS]
      .map((d) => `<button class="pill${ui.aiDeck === d.id ? ' on' : ''}" data-act="pick-ai" data-id="${d.id}">${esc(d.name)}</button>`)
      .join('')}</div>
    <button class="btn primary go" data-act="start">시작</button>
    <p class="note">카드 이름·수치는 모두 임시예요. 그림 자리는 세력 색으로만 칠해 두었어요.</p>
  </div>`;
}

function pbarHtml(v: GameView, side: Side): string {
  const p = v.players[side];
  const att = v.attacker === side;
  return `<div class="pbar ${side === ME ? 'me' : 'opp'}">
    <span class="who">${who(side)}<small>${esc(deckName(p.deckId))}</small></span>
    <span class="stat life"><i>생명</i><b>${Math.max(0, p.life)}</b></span>
    <span class="stat soul"><i>소울</i><b>${p.souls}</b></span>
    <span class="stat"><i>${side === AI ? `손 ${p.handCount} · ` : ''}덱 ${p.deckCount}</i></span>
    <span class="role ${att ? 'att' : 'dfd'}">${att ? '공격' : '방어'}</span>
  </div>`;
}

function isHl(side: Side, slot: number) {
  return ui.hl.refs?.some((r) => r.side === side && r.slot === slot);
}

function slotHtml(v: GameView, side: Side, i: number): string {
  const u = v.players[side].slots[i];
  const attrs = `data-act="slot" data-side="${side}" data-slot="${i}"`;
  const tgt = side === ME && isTarget({ slot: i }) ? ' target' : '';
  const duel = isHl(side, i) ? ' duel' : '';
  if (!u) {
    return `<button class="slot empty${tgt}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, 비어 있음"><span class="order">${i + 1}</span></button>`;
  }
  const itemChip = u.items.length ? `<span class="chip it">장비${u.items.length}</span>` : '';
  const spChip = u.hasSpell ? `<span class="chip sp">마법</span>` : '';
  if (u.hidden) {
    return `<button class="slot back${duel}" ${attrs} aria-label="상대 ${i + 1}번 칸, 뒷면 카드"><span class="order">${i + 1}</span><span class="mark">?</span><span class="chips">${itemChip}${spChip}</span></button>`;
  }
  const d = getDef(u.defId!) as UnitDef;
  const st = unitStats(unitInstOf(u), null);
  const coinChip = st.coins ? `<span class="chip co">동전${st.coins}</span>` : '';
  const fdChip = u.faceDown ? `<span class="chip fd">뒷면</span>` : '';
  const hurt = (u.hp ?? 0) < (u.maxHp ?? 0) ? ' hurt' : '';
  return `<button class="slot unit card f-${d.faction}${tgt}${duel}${u.faceDown ? ' mine-fd' : ''}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, ${esc(d.name)}">
    <span class="band${artClass(d.id)}"><span class="chips">${fdChip}${itemChip}${spChip}${coinChip}</span><span class="nm">${esc(d.name)}</span></span>
    <span class="st"><b class="a">${st.atk}</b><b class="d">${st.def}</b><b class="h${hurt}">${u.hp}</b></span>
  </button>`;
}

function landHtml(v: GameView): string {
  return v.terrains
    .map((t, i) => {
      const d = getDef(t.defId) as TerrainDef;
      const ctrl = t.controller === null ? '' : t.controller === ME ? ' ctrl-me' : ' ctrl-opp';
      const tgt = isTarget({ terrain: i }) ? ' target' : '';
      const duel = ui.hl.terrain === i ? ' duel' : '';
      const owner = t.controller === null ? '주인 없음' : `${who(t.controller)}의 땅`;
      return `<button class="tile t-${d.id}${ctrl}${tgt}${duel}" data-act="terrain" data-i="${i}" aria-label="${i + 1}번 땅 ${esc(d.name)}, ${owner}"><span class="ti-i">${CIRCLED[i]}</span><span class="ti-name">${esc(d.name)}</span><span class="ti-fx">${TERRAIN_SHORT[d.id] ?? ''}</span></button>`;
    })
    .join('');
}

function handHtml(v: GameView): string {
  const me = v.players[ME];
  return (me.hand ?? [])
    .map((c) => {
      const d = getDef(c.defId);
      const dim = !canAct() || d.cost > me.souls ? ' dim' : '';
      const sel = ui.selected === c.uid ? ' sel' : '';
      const sub = d.kind === 'unit' ? `${KIND_LABEL.unit} · ${(d as UnitDef).race}` : KIND_LABEL[d.kind];
      return `<button class="hcard card f-${d.faction}${dim}${sel}" data-act="hand" data-uid="${c.uid}" aria-label="${esc(d.name)}, 비용 ${d.cost}">
        <span class="band${artClass(d.id)}"><span class="nm">${esc(d.name)}</span></span><span class="cost">${d.cost}</span>
        <span class="kind">${sub}</span><span class="txt">${esc(cardText(d))}</span>
      </button>`;
    })
    .join('');
}

function boardHtml(v: GameView): string {
  const rowOf = (side: Side) =>
    `<div class="row ${side === ME ? 'my-row' : 'opp-row'}">${[0, 1, 2, 3, 4].map((i) => slotHtml(v, side, i)).join('')}</div>`;
  return `${pbarHtml(v, AI)}${rowOf(AI)}<div class="land">${landHtml(v)}</div>${rowOf(ME)}${pbarHtml(v, ME)}
    <div class="status"><span class="turn">${v.turn}턴</span><span class="${ui.err ? 'err' : ''}">${esc(ui.err || ui.status)}</span></div>
    <div class="info">${infoHtml(v)}</div>
    <div class="hand">${handHtml(v)}</div>
    <div class="actions">
      <button class="btn" data-act="rules" aria-label="규칙">규칙</button>
      <button class="btn" data-act="log">기록</button>
      <button class="btn" data-act="speed" aria-label="재생 속도">×${ui.speed}</button>
      <button class="btn primary" data-act="ready" ${canAct() ? '' : 'disabled'}>준비 완료</button>
    </div>`;
}

function overlayHtml(v: GameView): string {
  if (ui.overlay === 'dice' && ui.dice) {
    const last = ui.dice.rolls[ui.dice.rolls.length - 1];
    const rolling = ui.dice.rolling;
    const redo = ui.dice.rolls.length > 1 && !rolling ? `<p>같은 수가 나와 ${ui.dice.rolls.length - 1}번 다시 굴렸어요.</p>` : '';
    const res = rolling ? '<p>주사위를 굴리는 중…</p>' : `<p><b>${ui.dice.attacker === ME ? '내가' : '상대가'} 선공</b>이에요. 1턴 공격자가 되어 카드를 먼저 놓아요.</p>`;
    return `<div class="ov"><div class="sheet"><h2>공수 정하기</h2>
      <div class="dice">
        <div class="die${!rolling && ui.dice.attacker === ME ? ' win' : ''}"><div class="face" id="d0">${rolling ? '?' : last[0]}</div><div class="lbl">나</div></div>
        <div class="die${!rolling && ui.dice.attacker === AI ? ' win' : ''}"><div class="face" id="d1">${rolling ? '?' : last[1]}</div><div class="lbl">상대</div></div>
      </div>${redo}${res}
      <div class="row2"><button class="btn primary" data-act="dice-go" ${rolling ? 'disabled' : ''}>시작</button></div></div></div>`;
  }
  if (ui.overlay === 'card' && ui.zoom) {
    const d = getDef(ui.zoom);
    const sub = d.kind === 'unit' ? `${d.race} · ${d.faction}` : d.faction === '중립' ? KIND_LABEL[d.kind] : `${KIND_LABEL[d.kind]} · ${d.faction}`;
    const stats = d.kind === 'unit' ? `<div class="bstats"><b class="a">${d.atk}</b><b class="d">${d.def}</b><b class="h">${d.hp}</b>${d.coins ? `<span>동전 ${d.coins}</span>` : ''}</div>` : '';
    const art = artClass(d.id);
    return `<div class="ov" data-act="close"><div class="bigcard card f-${d.faction}">
      <div class="bart band${art}">${art ? '' : '<span class="noart">그림 자리</span>'}<span class="bcost">${d.cost}</span></div>
      <div class="bbody"><div class="bname">${esc(d.name)}</div><div class="bmeta">${sub}</div>${stats}<div class="btext">${describeDef(d, false)}</div></div>
    </div></div>`;
  }
  if (ui.overlay === 'rules') {
    const kw = Object.entries(KEYWORD_TEXT)
      .map(([k, t]) => `<li><b>${k}</b> ${t}</li>`)
      .join('');
    return `<div class="ov"><div class="sheet"><h2>시제품 규칙</h2><ul>
      <li>시작할 때 주사위로 선공을 정한다. 이후 턴마다 공수가 바뀐다.</li>
      <li>매 턴 둘 다 소울(기본 ${RULES.baseIncome} + 장악한 땅 수, 최대 ${RULES.soulCap})을 받고 카드를 1장 뽑는다.</li>
      <li><b>공격자가 먼저</b> 카드를 놓고, 방어자는 그걸 보고 응수한다. 유닛과 마법은 뒷면, 장비와 지형은 앞면.</li>
      <li><b>연전:</b> 양쪽 모두 왼쪽 칸 유닛부터 출전한다. 결투는 땅 ①부터 ⑤까지 이어진다. 이긴 유닛은 남은 체력으로 다음 땅에서 다음 상대와 싸운다.</li>
      <li>결투의 승자가 그 땅을 장악한다. 장악한 땅은 매 턴 소울 +1.</li>
      <li>결투: 동전(앞면마다 공격력 +1)을 던진 뒤 최대 ${RULES.maxExchanges}합. 피해 = 공격력 − 방어력(최소 1), 서로 동시에 친다. 같은 순간의 효과는 공격자 먼저.</li>
      <li>방어자 유닛이 바닥나면 공격자가 <b>돌파</b>해 본진에 공격력만큼 피해를 준다. 방어자는 휩쓸어도 땅만 차지한다.</li>
      <li>살아남은 유닛은 턴이 끝나면 체력이 회복된다. 생명이 0이 되면 진다.</li>
      <li>지형 카드는 중립이거나 내가 장악한 땅에만 덮어쓸 수 있다. 효과는 그 땅에서 싸우는 양쪽 모두에게 적용된다.</li>
      </ul><h2 style="font-size:20px;margin-top:12px">키워드</h2><ul class="kwl">${kw}</ul>
      <div class="row2"><button class="btn primary" data-act="close">닫기</button></div></div></div>`;
  }
  if (ui.overlay === 'log') {
    return `<div class="ov"><div class="sheet"><h2>기록</h2><ul class="log">${ui.log
      .slice(0, 120)
      .map((l) => `<li>${esc(l)}</li>`)
      .join('')}</ul><div class="row2"><button class="btn primary" data-act="close">닫기</button></div></div></div>`;
  }
  if (ui.overlay === 'over' && v.winner !== null) {
    const win = v.winner === ME;
    return `<div class="ov"><div class="sheet result"><div class="big ${win ? 'win' : 'lose'}">${win ? '승리' : '패배'}</div>
      <p>${v.turn}턴 · 내 생명 ${Math.max(0, v.players[ME].life)} · 상대 생명 ${Math.max(0, v.players[AI].life)}</p>
      <div class="row2" style="justify-content:center"><button class="btn" data-act="menu">덱 고르기</button><button class="btn primary" data-act="again">다시 하기</button></div></div></div>`;
  }
  return '';
}

// ── 효과 ──
function anchor(sel: string): { x: number; y: number } | null {
  const game = $app.querySelector('.game');
  const el = $app.querySelector(sel);
  if (!game || !el) return null;
  const g = game.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2 };
}
const unitSel = (r: UnitRef) => `[data-act="slot"][data-side="${r.side}"][data-slot="${r.slot}"]`;
const tileSel = (i: number) => `[data-act="terrain"][data-i="${i}"]`;

function pop(sel: string, text: string, cls: string, dy = 0): void {
  const p = anchor(sel);
  const fx = document.getElementById('fx');
  if (!p || !fx) return;
  const el = document.createElement('div');
  el.className = `pop ${cls}`;
  el.textContent = text;
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y + dy}px`;
  el.style.animationDuration = `${1000 / ui.speed}ms`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), 1000 / ui.speed + 50);
}

function banner(big: string, sub: string, ms = 1100): void {
  const fx = document.getElementById('fx');
  if (!fx) return;
  fx.querySelectorAll('.banner').forEach((b) => b.remove());
  const el = document.createElement('div');
  el.className = 'banner';
  el.innerHTML = `<div class="big">${esc(big)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), ms / ui.speed);
}

const DELAY: Partial<Record<GameEvent['t'], number>> = {
  turnStart: 900, battleStart: 800, duelStart: 700, reveal: 650, ability: 800, steal: 900, burn: 800,
  spell: 900, coins: 750, hit: 650, heal: 450, death: 600, duelEnd: 350, capture: 500, sweep: 800,
  breakthrough: 1300, battleEnd: 400, fatigue: 700,
};

function unitName(v: GameView, r: UnitRef): string {
  const u = v.players[r.side].slots[r.slot];
  return u ? nameOf(u.defId) : '유닛';
}

function eventText(ev: GameEvent, v: GameView): string | null {
  switch (ev.t) {
    case 'dice': return `주사위 ${ev.rolls.map((r) => `${r[0]}:${r[1]}`).join(', ')} → ${who(ev.attacker)} 선공`;
    case 'turnStart': return `── ${ev.turn}턴 · ${who(ev.attacker)} 공격 ──`;
    case 'income': return `${who(ev.side)} 소울 +${ev.amount} → ${ev.souls}`;
    case 'draw': return ev.side === ME && ev.defId ? `뽑음: ${nameOf(ev.defId)}` : null;
    case 'fatigue': return `${who(ev.side)} 덱이 비어 생명 −${ev.damage}`;
    case 'placed': {
      const n = nameOf(ev.defId);
      if (ev.kind === 'unit') return `${who(ev.side)}: ${ev.target + 1}번 칸에 ${ev.defId ? n : '뒷면 유닛'}`;
      if (ev.kind === 'item') return `${who(ev.side)}: ${ev.target + 1}번 유닛에 장비 ${n}`;
      if (ev.kind === 'spell') return `${who(ev.side)}: ${ev.target + 1}번 유닛에 ${ev.defId ? `마법 ${n}` : '뒷면 마법'}`;
      return `${who(ev.side)}: ${ev.target + 1}번 땅을 ${n}(으)로`;
    }
    case 'battleStart': return '전투 시작';
    case 'duelStart': return `결투 ${ev.index + 1} · ${nameOf(ev.terrain)}`;
    case 'reveal': return `${who(ev.ref.side)} ${nameOf(ev.defId)} 공개`;
    case 'spell': return `${who(ev.ref.side)} 마법 ${nameOf(ev.defId)}: ${(getDef(ev.defId) as SpellDef).text}`;
    case 'ability': return `${unitName(v, ev.ref)} · ${ev.keyword}: ${ev.text}`;
    case 'steal': return `${unitName(v, ev.ref)}이(가) ${nameOf(ev.itemDefId)}을(를) 빼앗았다`;
    case 'burn': return `${unitName(v, ev.ref)}의 장비 ${ev.count}개가 불탔다`;
    case 'coins': return `${unitName(v, ev.ref)} 동전 ${ev.flips.map((f) => (f ? '앞' : '뒤')).join('')} → 공격 +${ev.flips.filter(Boolean).length}`;
    case 'hit': return `${unitName(v, ev.to)} −${ev.damage} (체력 ${Math.max(0, ev.hp)})${ev.shattered ? ' · 깨짐!' : ''}`;
    case 'heal': return `${unitName(v, ev.ref)} 체력 +${ev.amount}`;
    case 'death': return `${who(ev.ref.side)} ${nameOf(ev.defId)} 쓰러짐`;
    case 'duelEnd': return ev.winner === null ? '무승부: 둘 다 물러난다' : `결투 ${ev.index + 1}: ${who(ev.winner)} 승리`;
    case 'capture': return `${CIRCLED[ev.index]} ${who(ev.side)}의 땅`;
    case 'sweep': return `${who(ev.side)}가 남은 땅을 휩쓸었다`;
    case 'breakthrough': return `돌파! ${who(ev.ref.side === ME ? AI : ME)} 본진 −${ev.damage} (생명 ${Math.max(0, ev.life)})`;
    case 'battleEnd': return '전투 끝';
    case 'gameOver': return `${who(ev.winner)} 승리`;
    default: return null;
  }
}

function onEvent(ev: GameEvent, v: GameView): void {
  switch (ev.t) {
    case 'turnStart':
      ui.status = `${ev.attacker === ME ? '내가' : '상대가'} 공격하는 턴`;
      banner(`${ev.turn}턴`, ev.attacker === ME ? '내가 공격 · 먼저 놓는다' : '상대가 공격 · 상대가 먼저 놓는다');
      break;
    case 'prepTurn':
      if (ev.side === ME) {
        ui.status = v.attacker === ME ? '내가 먼저 놓을 차례' : '상대 배치를 보고 응수할 차례';
      } else ui.status = '상대가 준비하는 중…';
      break;
    case 'placed':
      if (ev.side === AI) pop(ev.kind === 'terrain' ? tileSel(ev.target) : unitSel({ side: AI, slot: ev.target }), ev.kind === 'unit' ? '배치' : ev.kind === 'spell' ? '마법?' : nameOf(ev.defId), 'word');
      break;
    case 'battleStart':
      ui.status = '전투 · 왼쪽 유닛부터 연전';
      banner('전투', '땅 ①부터 연전이 시작된다', 1000);
      break;
    case 'duelStart':
      ui.hl = { terrain: ev.index, refs: [ev.att, ev.dfd] };
      ui.status = `결투 ${ev.index + 1}/5 · ${nameOf(ev.terrain)}`;
      break;
    case 'reveal':
      pop(unitSel(ev.ref), '공개', 'word');
      ui.status = `결투 ${(ui.hl.terrain ?? 0) + 1}/5 · ${unitName(v, ui.hl.refs?.[0] ?? ev.ref)} 대 ${unitName(v, ui.hl.refs?.[1] ?? ev.ref)}`;
      break;
    case 'spell':
      pop(unitSel(ev.ref), nameOf(ev.defId), 'word');
      ui.status = `${who(ev.ref.side)} 마법 ${nameOf(ev.defId)}`;
      break;
    case 'ability':
      pop(unitSel(ev.ref), ev.keyword, 'word');
      break;
    case 'steal':
      pop(unitSel(ev.ref), `강탈 ${nameOf(ev.itemDefId)}`, 'word');
      break;
    case 'burn':
      pop(unitSel(ev.ref), ev.count ? '장비 소각' : '태울 장비 없음', 'word');
      break;
    case 'coins':
      pop(unitSel(ev.ref), `${ev.flips.map((f) => (f ? '●' : '○')).join('')} +${ev.flips.filter(Boolean).length}`, 'coin', -18);
      break;
    case 'hit':
      pop(unitSel(ev.to), `−${ev.damage}`, 'dmg');
      if (ev.shattered) pop(unitSel(ev.to), '깨짐!', 'word', 22);
      break;
    case 'heal':
      pop(unitSel(ev.ref), `+${ev.amount}`, 'heal', 16);
      break;
    case 'death':
      pop(unitSel(ev.ref), '쓰러짐', 'word');
      break;
    case 'duelEnd':
      ui.status = ev.winner === null ? '무승부 · 둘 다 물러난다' : `${who(ev.winner)} 승리`;
      ui.hl = {};
      break;
    case 'capture':
      pop(tileSel(ev.index), ev.side === ME ? '내 땅' : '상대 땅', 'word');
      break;
    case 'sweep':
      banner(ev.side === ME ? '휩쓸기' : '상대가 휩쓴다', '남은 땅을 모두 차지한다', 1000);
      break;
    case 'breakthrough':
      banner(`돌파! −${ev.damage}`, ev.ref.side === ME ? '상대 본진에 피해' : '내 본진에 피해', 1400);
      break;
    case 'battleEnd':
      ui.status = '전투 끝';
      ui.hl = {};
      break;
    case 'gameOver':
      ui.overlay = 'over';
      break;
    default:
      break;
  }
}

async function showDice(ev: Extract<GameEvent, { t: 'dice' }>): Promise<void> {
  return new Promise((resolve) => {
    ui.dice = { rolls: ev.rolls, attacker: ev.attacker, rolling: true, done: resolve };
    ui.overlay = 'dice';
    render();
    const spin = setInterval(() => {
      for (const id of ['d0', 'd1']) {
        const el = document.getElementById(id);
        if (el) el.textContent = String(1 + Math.floor(Math.random() * 6));
      }
    }, 70);
    setTimeout(() => {
      clearInterval(spin);
      if (ui.dice) ui.dice.rolling = false;
      render();
    }, 900);
  });
}

async function play(res: StepResult, quiet = false): Promise<void> {
  for (let i = 0; i < res.events.length; i++) {
    const ev = eventFor(res.events[i], ME);
    ui.view = getView(res.frames[i], ME);
    if (ev.t === 'dice') {
      await showDice(ev);
      ui.overlay = null;
    }
    const line = eventText(ev, ui.view);
    if (line) ui.log.unshift(line);
    onEvent(ev, ui.view);
    render();
    const d = ev.t === 'placed' ? (ev.side === AI ? 420 : 0) : (DELAY[ev.t] ?? 0);
    if (d && !quiet) await sleep(d / ui.speed);
  }
  ui.state = res.state;
  ui.view = getView(res.state, ME);
  ui.hl = {};
  if (res.state.phase === 'over') ui.overlay = 'over';
  render();
}

async function runAI(): Promise<void> {
  while (ui.state && ui.state.phase === 'prep' && ui.state.preparing === AI) {
    const a = chooseAction(ui.state, AI);
    await play(applyAction(ui.state, AI, a));
  }
}

async function startGame(): Promise<void> {
  const ai = ui.aiDeck === 'random' ? DECKS[Math.floor(Math.random() * DECKS.length)].id : ui.aiDeck;
  const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0;
  const res = createGame([ui.myDeck, ai], seed);
  Object.assign(ui, { screen: 'game', state: res.state, log: [], busy: true, hl: {}, overlay: null, selected: null, info: null, err: '', status: '' });
  ui.view = getView(res.frames[0], ME);
  $app.innerHTML = '';
  render();
  await play(res);
  await runAI();
  ui.busy = false;
  render();
}

function tryAction(a: Action): void {
  const err = checkAction(ui.state!, ME, a);
  if (err) {
    ui.err = err;
    render();
    return;
  }
  const res = applyAction(ui.state!, ME, a);
  for (const ev of res.events) {
    const line = eventText(ev, getView(res.state, ME));
    if (line) ui.log.unshift(line);
  }
  ui.state = res.state;
  ui.view = getView(res.state, ME);
  ui.selected = null;
  ui.err = '';
  render();
}

async function doReady(): Promise<void> {
  if (!canAct()) return;
  ui.busy = true;
  ui.selected = null;
  ui.info = null;
  ui.err = '';
  render();
  await play(applyAction(ui.state!, ME, { type: 'ready' }));
  await runAI();
  ui.busy = false;
  render();
}

$app.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'pick-my') { ui.myDeck = el.dataset.id!; render(); return; }
  if (act === 'pick-ai') { ui.aiDeck = el.dataset.id!; render(); return; }
  if (act === 'start' || act === 'again') { void startGame(); return; }
  if (act === 'menu') { ui.screen = 'select'; ui.overlay = null; ui.state = null; render(); return; }
  if (act === 'dice-go') { const d = ui.dice; if (d && !d.rolling) { ui.dice = null; d.done(); } return; }
  if (act === 'rules' || act === 'log') { ui.overlay = act; render(); return; }
  if (act === 'zoom') { ui.zoom = el.dataset.id!; ui.overlay = 'card'; render(); return; }
  if (act === 'close') { ui.overlay = ui.state?.phase === 'over' ? 'over' : null; ui.zoom = null; render(); return; }
  if (act === 'speed') { ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1; render(); return; }
  if (act === 'ready') { void doReady(); return; }
  if (!ui.view) return;
  ui.err = '';
  if (act === 'hand') {
    const uid = Number(el.dataset.uid);
    ui.info = { kind: 'hand', uid };
    if (canAct()) ui.selected = ui.selected === uid ? null : uid;
    render();
    return;
  }
  if (act === 'slot') {
    const side = Number(el.dataset.side) as Side;
    const slot = Number(el.dataset.slot);
    if (side === ME && ui.selected !== null && canAct()) {
      const a = actionFor({ slot });
      if (a) { tryAction(a); ui.info = { kind: 'slot', side, slot }; render(); return; }
    }
    ui.info = { kind: 'slot', side, slot };
    render();
    return;
  }
  if (act === 'terrain') {
    const i = Number(el.dataset.i);
    if (ui.selected !== null && canAct()) {
      const a = actionFor({ terrain: i });
      if (a) { tryAction(a); ui.info = { kind: 'terrain', i }; render(); return; }
    }
    ui.info = { kind: 'terrain', i };
    render();
  }
});

// ── 시작 (새로고침해도 진행 중인 판을 이어서) ──
interface HotApi {
  snapshot?: (fn: () => unknown) => void;
  ready?: (fn: (data: unknown) => void) => void;
  data?: unknown;
}
const hot = (window as unknown as { claude?: { hot?: HotApi } }).claude?.hot;
hot?.snapshot?.(() => ({ myDeck: ui.myDeck, aiDeck: ui.aiDeck, state: ui.busy ? null : ui.state, log: ui.log.slice(0, 60) }));

function boot(data: unknown): void {
  const d = (data ?? {}) as { myDeck?: string; aiDeck?: string; state?: GameState | null; log?: string[] };
  if (d.myDeck) ui.myDeck = d.myDeck;
  if (d.aiDeck) ui.aiDeck = d.aiDeck;
  if (d.state && d.state.phase === 'prep') {
    ui.screen = 'game';
    ui.state = d.state;
    ui.view = getView(d.state, ME);
    ui.log = d.log ?? [];
    ui.status = d.state.preparing === ME ? '이어서 하기 · 내 차례' : '';
    render();
    if (d.state.preparing === AI) {
      ui.busy = true;
      void runAI().then(() => { ui.busy = false; render(); });
    }
    return;
  }
  render();
}
injectArtStyles();
if (hot?.ready) hot.ready(boot);
else boot(hot?.data ?? {});
