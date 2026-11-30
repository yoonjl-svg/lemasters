// 시제품 화면 (엔진 v0.2). 규칙은 전부 engine에 있고, 여기서는 보여주고 입력만 받는다.
import './style.css';
import { artClass, injectArtStyles } from './art';
import { stageClose, stageEvent, stageIsOpen, stageKeeps, stageReset, stageSpeed } from './stage';
import {
  CONSUMED_ITEMS,
  DECKS,
  RULES,
  applyAction,
  cardCost,
  checkAction,
  chooseAction,
  createGame,
  eventFor,
  getDef,
  getView,
  siteNeed,
  type Action,
  type CardDef,
  type GameEvent,
  type GameState,
  type GameView,
  type Side,
  type SiteDef,
  type StepResult,
  type UnitDef,
  type UnitRef,
  type UnitView,
} from '../engine';

const ME: Side = 0;
const AI: Side = 1;
const $app = document.getElementById('app')!;

type Hl = { terrain?: number; refs?: UnitRef[] };
type InfoT = { kind: 'hand'; uid: number } | { kind: 'slot'; side: Side; slot: number } | { kind: 'terrain'; i: number } | null;
type Overlay = null | 'rules' | 'log' | 'over' | 'dice' | 'card' | 'shuffle' | 'discard';

const ui = {
  screen: 'select' as 'select' | 'game',
  myDeck: 'glass',
  aiDeck: 'random',
  state: null as GameState | null,
  view: null as GameView | null,
  prevView: null as GameView | null,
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
  discardSide: ME as Side,
};

const TERRAIN_SHORT: Record<string, string> = {
  plain: '효과 없음',
  vacant_lot: '지물 조건 −1턴',
  hill: '동전 +1',
  riverside: '장비가 손으로',
  forest: '짐승 공+1',
  sandbank: '공−1 비행 제외',
  ruins: '지물 불가 · 승자 1장',
};
const KIND_LABEL = { unit: '유닛', item: '특수', spell: '전략', terrain: '지형', site: '지물' } as const;
const RARITY = { C: '커먼', R: '레어', U: '유니크' } as const;
const CIRCLED = ['①', '②', '③', '④', '⑤'];
const DUMP_ICON =
  '<svg viewBox="0 0 20 16" width="18" height="14" aria-hidden="true"><path d="M1 15 L6 6 L9 9 L13 3 L19 15 Z" fill="currentColor" opacity=".9"/><path d="M5 12h3M11 11h3M8 14h4" stroke="#0f1d1a" stroke-width="1.4"/></svg>';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const nameOf = (id: string | null) => (id ? getDef(id).name : '뒷면 카드');
const who = (side: Side) => (side === ME ? '나' : '상대');
const deckName = (id: string) => DECKS.find((d) => d.id === id)?.name ?? id;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const canAct = () => !!ui.state && !ui.busy && ui.state.phase === 'prep' && ui.state.preparing === ME;
const costOf = (d: CardDef) => (ui.state ? cardCost(ui.state, ME, d) : d.cost);

// ── 카드 설명 ──
function cardText(d: CardDef): string {
  if (d.kind === 'unit') return `공${d.atk} 방${d.def} 체${d.hp}${d.shatter ? ` 깨짐${d.shatter}` : ''}`;
  return d.text;
}

function kindLine(d: CardDef): string {
  const sub = d.kind === 'unit' ? d.form : d.kind === 'item' ? d.sub : '';
  return [KIND_LABEL[d.kind], sub, d.faction !== '중립' ? d.faction : '', d.rarity ? RARITY[d.rarity] : ''].filter(Boolean).join(' · ');
}

function describeDef(d: CardDef, withHead = true): string {
  const head = withHead ? `<b>${esc(d.name)}</b> · ${esc(kindLine(d))} · 비용 ${d.cost}<br>` : '';
  if (d.kind === 'unit') {
    const st = withHead ? `공격 ${d.atk} · 방어 ${d.def} · 체력 ${d.hp}${d.shatter ? ` · <span class="kw">깨짐 ${d.shatter}</span>` : ''}${d.flying ? ' · 비행' : ''}<br>` : '';
    const sh = d.shatter ? `<br><small>깨짐 ${d.shatter}: 한 번에 ${d.shatter} 이상 맞으면 바로 쓰러진다.</small>` : '';
    return `${head}${st}${esc(d.text)}${sh}`;
  }
  if (d.kind === 'item') {
    const how = CONSUMED_ITEMS.has(d.id)
      ? d.id === 'recycling'
        ? '내 빈 칸을 고른다. 내가 점거한 땅의 잔해 1개를 쓴다.'
        : '내 유닛 하나에 쓰고 매립지로 간다.'
      : '내 유닛에 붙인다. 앞면으로 보이고, 유닛이 쓰러지면 함께 잃는다.';
    return `${head}${esc(d.text)}<br><small>${how}</small>`;
  }
  if (d.kind === 'spell') return `${head}${esc(d.text)}<br><small>내 유닛에 뒷면으로 붙인다. 그 유닛이 결투에 나설 때 열린다.</small>`;
  if (d.kind === 'site') {
    return `${head}${esc(d.text)}<br><small>내가 ${d.hold}턴 이상 점거한 땅에 세운다${d.landmark ? ' (랜드마크)' : ''}. 땅을 빼앗기면 작동을 멈춘다.</small>`;
  }
  return `${head}${esc(d.text)}<br><small>주인 없는 땅이나 내 땅에 덮어쓴다. 그 땅에서 싸우는 양쪽 모두에게 적용된다.</small>`;
}

function describeUnit(u: UnitView): string {
  const items = u.items.length ? `붙은 특수: ${u.items.map((i) => esc(nameOf(i))).join(', ')}` : '';
  if (u.hidden) {
    return `<b>숨은 유닛</b> · 투명 등으로 가려져 있다. 결투에 나설 때 정체가 드러난다.${items ? '<br>' + items : ''}${u.hasSpell ? '<br>전략 카드가 하나 붙어 있다.' : ''}`;
  }
  const d = getDef(u.defId!) as UnitDef;
  const now = `지금: 공격 ${u.atk} · 방어 ${u.def} · 체력 ${u.hp}/${u.maxHp} <small>(지형 보너스는 싸우는 땅에서 더한다)</small>`;
  const sp = u.spellDefId ? `붙인 전략: ${esc(nameOf(u.spellDefId))}` : u.hasSpell ? '전략 카드가 하나 붙어 있다.' : '';
  const fd = u.faceDown ? (u.defId === 'hologram_knight' ? '상대에게는 다른 유닛으로 보인다 (위장).' : '상대에게 정체가 가려져 있다.') : '';
  const tk = u.token ? '효과로 생긴 유닛 (쓰러지면 사라진다).' : '';
  return [describeDef(d), now, items, sp, fd, tk].filter(Boolean).join('<br>');
}

function infoDefId(v: GameView): string | null {
  const t = ui.info;
  if (t?.kind === 'hand') return v.players[ME].hand?.find((h) => h.uid === t.uid)?.defId ?? null;
  if (t?.kind === 'slot') return v.players[t.side].slots[t.slot]?.defId ?? null;
  if (t?.kind === 'terrain') {
    const tr = v.terrains[t.i];
    return tr.site?.defId ?? (tr.defId === 'plain' ? null : tr.defId);
  }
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
      const where = {
        unit: '내 빈 칸',
        item: d.id === 'recycling' ? '내 빈 칸' : '내 유닛',
        spell: '전략이 없는 내 유닛',
        terrain: '땅',
        site: '내 땅',
      }[d.kind];
      let hint = '';
      if (ui.selected === c.uid) {
        const any = [0, 1, 2, 3, 4].some((i) => isTarget({ slot: i }) || isTarget({ terrain: i }));
        hint = any ? `<br><b>→ 금색으로 표시된 ${where}을(를) 누르세요.</b>` : `<br><b>지금은 놓을 곳이 없어요. ${esc(whyNot(c.uid))}</b>`;
      }
      const cost = costOf(d) !== d.cost ? ` <small>(지물 덕분에 지금 비용 ${costOf(d)})</small>` : '';
      return describeDef(d) + cost + hint;
    }
  }
  if (t?.kind === 'slot') {
    const u = v.players[t.side].slots[t.slot];
    if (u) return describeUnit(u);
    return `${who(t.side)}의 ${t.slot + 1}번 칸 · 비어 있음. 공격할 때 왼쪽 칸부터 한 번씩 나선다.`;
  }
  if (t?.kind === 'terrain') {
    const tr = v.terrains[t.i];
    const d = getDef(tr.defId);
    const owner = tr.controller === null ? '아직 주인이 없다' : `${who(tr.controller)}의 땅 · ${tr.hold}턴째 점거 (매 턴 소울 +1)`;
    let site = '';
    if (tr.site) {
      const sd = getDef(tr.site.defId);
      const on = tr.controller === tr.site.owner;
      site = `<br>지물 <b>${esc(sd.name)}</b> (${who(tr.site.owner)}) · ${esc(sd.text)}${on ? '' : ' <b>· 주인이 땅을 잃어 멈춤</b>'}`;
    }
    const debris = tr.debris ? `<br>잔해 ${tr.debris}개가 쌓여 있다.` : '';
    const selId = ui.selected !== null ? v.players[ME].hand?.find((h) => h.uid === ui.selected)?.defId : undefined;
    const selDef = selId ? getDef(selId) : null;
    const need = selDef?.kind === 'site' ? `<br><b>${esc(selDef.name)}: 이 땅에서는 점거 ${siteNeed(tr, selDef as SiteDef)}턴이 필요하다.</b>` : '';
    return `<b>${CIRCLED[t.i]} ${esc(d.name)}</b> · ${esc(d.text)}<br>${owner}. ${t.i + 1}번 칸 방어 유닛의 결투가 여기서 벌어진다.${site}${debris}${need}`;
  }
  if (canAct()) return '손패에서 카드를 누르면 설명이 나오고, 놓을 곳이 금색으로 표시돼요. 다 놓았으면 ‘준비 완료’.';
  return '카드나 땅을 누르면 설명이 나와요.';
}

// ── 놓을 곳 ──
function actionFor(target: { slot?: number; terrain?: number }, uid = ui.selected): Action | null {
  if (uid === null || !ui.state) return null;
  const c = ui.state.players[ME].hand.find((h) => h.uid === uid);
  if (!c) return null;
  const d = getDef(c.defId);
  if (target.slot !== undefined) {
    if (d.kind === 'unit') return { type: 'summon', card: c.uid, slot: target.slot };
    if (d.kind === 'item') return { type: 'equip', card: c.uid, slot: target.slot };
    if (d.kind === 'spell') return { type: 'spell', card: c.uid, slot: target.slot };
  }
  if (target.terrain !== undefined) {
    if (d.kind === 'terrain') return { type: 'terrain', card: c.uid, index: target.terrain };
    if (d.kind === 'site') return { type: 'site', card: c.uid, index: target.terrain };
  }
  return null;
}
function isTarget(target: { slot?: number; terrain?: number }): boolean {
  if (!canAct()) return false;
  const a = actionFor(target);
  return !!a && checkAction(ui.state!, ME, a) === null;
}
/** 놓을 곳이 없을 때, 엔진이 말하는 이유 하나 */
function whyNot(uid: number): string {
  const errs: string[] = [];
  for (let i = 0; i < 5; i++) {
    for (const a of [actionFor({ slot: i }, uid), actionFor({ terrain: i }, uid)]) {
      if (a) errs.push(checkAction(ui.state!, ME, a) ?? '');
    }
  }
  const rank = (e: string) => (e.includes('점거') && e.includes('턴') ? 0 : e.includes('소울') ? 1 : 2);
  const best = errs.filter(Boolean).sort((x, y) => rank(x) - rank(y))[0];
  return best ? best.replace(/다$/, '다.') : '';
}

// ── 그리기 ──
function render(): void {
  if (ui.screen === 'select') {
    $app.innerHTML = selectHtml();
    return;
  }
  if (!$app.querySelector('.game')) {
    $app.innerHTML = '<div class="game"><div id="board"></div><div id="fx"></div><div id="stage" hidden></div><div id="ov"></div></div>';
  }
  stageSpeed(ui.speed);
  const v = ui.view!;
  document.getElementById('board')!.innerHTML = boardHtml(v);
  document.getElementById('ov')!.innerHTML = overlayHtml(v);
}

function selectHtml(): string {
  const deckBtn = (act: string, id: string, on: boolean) => {
    const d = DECKS.find((x) => x.id === id)!;
    const apex = getDef(d.apex);
    const n = d.cards.reduce((s, [, k]) => s + k, 0);
    return `<button class="deck f-${d.faction}${on ? ' on' : ''}" data-act="${act}" data-id="${id}"><div class="band${artClass(apex.id)}"><span>${esc(d.name)}</span></div><p>${esc(d.pitch)}<br><small>${n}장 · 최강 ${esc(apex.name)}</small></p></button>`;
  };
  return `<div class="select">
    <h1>머티리얼즈 시험판</h1>
    <p class="lead">동전 결투 · 마주 본 칸 · 땅 점거와 지물. 기본 덱 39장에 보너스 1장을 섞어 AI와 한 판 해요.</p>
    <h3>내 덱</h3>
    <div class="decks">${DECKS.map((d) => deckBtn('pick-my', d.id, ui.myDeck === d.id)).join('')}</div>
    <h3>상대 덱</h3>
    <div class="pills">${[{ id: 'random', name: '무작위' }, ...DECKS]
      .map((d) => `<button class="pill${ui.aiDeck === d.id ? ' on' : ''}" data-act="pick-ai" data-id="${d.id}">${esc(d.name)}</button>`)
      .join('')}</div>
    <button class="btn primary go" data-act="start">시작</button>
    <p class="note">수치와 효과는 검증 중인 가안이에요. 일부 카드 효과는 엔진에서 단순하게 처리해요.</p>
  </div>`;
}

function pbarHtml(v: GameView, side: Side): string {
  const p = v.players[side];
  const att = v.attacker === side;
  return `<div class="pbar ${side === ME ? 'me' : 'opp'}">
    <span class="who">${who(side)}<small>${esc(deckName(p.deckId))}</small></span>
    <span class="stat life" title="라이프"><i>♥</i><b>${Math.max(0, p.life)}</b></span>
    <span class="stat soul" title="소울"><i>소울</i><b>${p.souls}</b></span>
    <span class="stat"><i>${side === AI ? `손${p.handCount} ` : ''}덱${p.deckCount}</i></span>
    <button class="stat dump" data-act="discard" data-side="${side}" aria-label="${who(side)} 매립지 ${p.discardCount}장">${DUMP_ICON}<b>${p.discardCount}</b></button>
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
    return `<button class="slot empty${tgt}${duel}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, 비어 있음"><span class="order">${i + 1}</span></button>`;
  }
  const itemChip = u.items.length ? `<span class="chip it">특${u.items.length}</span>` : '';
  const spChip = u.hasSpell ? `<span class="chip sp">전략</span>` : '';
  if (u.hidden) {
    return `<button class="slot back${duel}" ${attrs} aria-label="상대 ${i + 1}번 칸, 뒷면 카드"><span class="order">${i + 1}</span><span class="mark">?</span><span class="chips">${itemChip}${spChip}</span></button>`;
  }
  const d = getDef(u.defId!) as UnitDef;
  const fdChip = u.faceDown ? `<span class="chip fd">숨음</span>` : '';
  const tkChip = u.token ? `<span class="chip tk">토큰</span>` : '';
  const hurt = (u.hp ?? 0) < (u.maxHp ?? 0) ? ' hurt' : '';
  return `<button class="slot unit card f-${d.faction}${tgt}${duel}${u.faceDown ? ' mine-fd' : ''}" ${attrs} aria-label="${who(side)} ${i + 1}번 칸, ${esc(d.name)}">
    <span class="band${artClass(d.id)}"><span class="chips">${fdChip}${tkChip}${itemChip}${spChip}</span><span class="nm">${esc(d.name)}</span></span>
    <span class="st"><b class="a">${u.atk}</b><b class="d">${u.def}</b><b class="h${hurt}">${u.hp}</b></span>
  </button>`;
}

function landHtml(v: GameView): string {
  return v.terrains
    .map((t, i) => {
      const d = getDef(t.defId);
      const ctrl = t.controller === null ? '' : t.controller === ME ? ' ctrl-me' : ' ctrl-opp';
      const tgt = isTarget({ terrain: i }) ? ' target' : '';
      const duel = ui.hl.terrain === i ? ' duel' : '';
      const owner = t.controller === null ? '주인 없음' : `${who(t.controller)}의 땅 ${t.hold}턴`;
      const hold = t.controller === null ? '' : `<span class="ti-hold ${t.controller === ME ? 'me' : 'opp'}">${t.hold}턴</span>`;
      const debris = t.debris ? `<span class="ti-deb" title="잔해">잔해${t.debris}</span>` : '';
      let site = '';
      if (t.site) {
        const off = t.controller !== t.site.owner ? ' off' : '';
        site = `<span class="ti-site ${t.site.owner === ME ? 'me' : 'opp'}${off}">${esc(getDef(t.site.defId).name)}</span>`;
      }
      return `<button class="tile t-${d.id}${ctrl}${tgt}${duel}" data-act="terrain" data-i="${i}" aria-label="${i + 1}번 땅 ${esc(d.name)}, ${owner}"><span class="ti-i">${CIRCLED[i]}</span>${debris}<span class="ti-name">${esc(d.name)}</span><span class="ti-fx">${TERRAIN_SHORT[d.id] ?? ''}</span>${site}${hold}</button>`;
    })
    .join('');
}

function handHtml(v: GameView): string {
  const me = v.players[ME];
  return (me.hand ?? [])
    .map((c) => {
      const d = getDef(c.defId);
      const cost = costOf(d);
      const dim = !canAct() || cost > me.souls ? ' dim' : '';
      const sel = ui.selected === c.uid ? ' sel' : '';
      const sub = d.kind === 'unit' ? `${KIND_LABEL.unit} · ${d.form}` : KIND_LABEL[d.kind];
      return `<button class="hcard card f-${d.faction}${dim}${sel}" data-act="hand" data-uid="${c.uid}" aria-label="${esc(d.name)}, 비용 ${cost}">
        <span class="band${artClass(d.id)}"><span class="nm">${esc(d.name)}</span></span><span class="cost${cost < d.cost ? ' cheap' : ''}">${cost}</span>
        <span class="kind">${esc(sub)}</span><span class="txt">${esc(cardText(d))}</span>
      </button>`;
    })
    .join('');
}

function boardHtml(v: GameView): string {
  const rowOf = (side: Side) =>
    `<div class="row ${side === ME ? 'my-row' : 'opp-row'}">${[0, 1, 2, 3, 4].map((i) => slotHtml(v, side, i)).join('')}</div>`;
  const shuffled = v.players[ME].shuffledThisTurn;
  return `${pbarHtml(v, AI)}${rowOf(AI)}<div class="land">${landHtml(v)}</div>${rowOf(ME)}${pbarHtml(v, ME)}
    <div class="status"><span class="turn">${v.turn}턴</span><span class="${ui.err ? 'err' : ''}">${esc(ui.err || ui.status)}</span></div>
    <div class="info">${infoHtml(v)}</div>
    <div class="hand">${handHtml(v)}</div>
    <div class="actions">
      <button class="btn" data-act="rules" aria-label="규칙">규칙</button>
      <button class="btn" data-act="log">기록</button>
      <button class="btn" data-act="shuffle" ${canAct() && !shuffled && v.players[ME].deckCount + v.players[ME].handCount > 0 ? '' : 'disabled'} aria-label="덱 섞기">${shuffled ? '섞음' : '섞기'}</button>
      <button class="btn" data-act="speed" aria-label="재생 속도">×${ui.speed}</button>
      <button class="btn primary" data-act="ready" ${canAct() ? '' : 'disabled'}>준비 완료</button>
    </div>`;
}

function bonusLine(): string {
  const s = ui.state;
  if (!s) return '';
  const mine = s.players[ME].bonus;
  const theirs = s.players[AI].bonus;
  if (!mine && !theirs) return '';
  return `<div class="bonus">
    <div><small>내 보너스</small><b>${esc(nameOf(mine))}</b><span>${mine ? esc(kindLine(getDef(mine))) : ''}</span></div>
    <div><small>상대 보너스</small><b>${esc(nameOf(theirs))}</b><span>${theirs ? esc(kindLine(getDef(theirs))) : ''}</span></div>
  </div><p class="fine">지형을 뺀 모든 카드 종류 중 무작위 1장이 각자 덱에 섞여 40장이 됐어요.</p>`;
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
      </div>${redo}${res}${rolling ? '' : bonusLine()}
      <div class="row2"><button class="btn primary" data-act="dice-go" ${rolling ? 'disabled' : ''}>시작</button></div></div></div>`;
  }
  if (ui.overlay === 'card' && ui.zoom) {
    const d = getDef(ui.zoom);
    const stats =
      d.kind === 'unit'
        ? `<div class="bstats"><b class="a">${d.atk}</b><b class="d">${d.def}</b><b class="h">${d.hp}</b>${d.shatter ? `<span>깨짐 ${d.shatter}</span>` : ''}</div>`
        : d.kind === 'site'
          ? `<div class="bstats"><span>점거 ${d.hold}턴${d.landmark ? ' · 랜드마크' : ''}</span></div>`
          : '';
    const art = artClass(d.id);
    return `<div class="ov" data-act="close"><div class="bigcard card f-${d.faction}">
      <div class="bart band${art}">${art ? '' : '<span class="noart">그림 자리</span>'}<span class="bcost">${d.cost}</span></div>
      <div class="bbody"><div class="bname">${esc(d.name)}</div><div class="bmeta">${esc(kindLine(d))}</div>${stats}<div class="btext">${describeDef(d, false)}</div></div>
    </div></div>`;
  }
  if (ui.overlay === 'shuffle') {
    return `<div class="ov"><div class="sheet"><h2>덱을 섞을까요?</h2>
      <p>손패 ${v.players[ME].handCount}장을 모두 덱에 돌려보내 섞고, 그중 <b>1장을 매립지</b>로 버린 뒤, 손패를 <b>${RULES.shuffleRefill}장</b>까지 무작위로 다시 채워요. 한 턴에 한 번만 할 수 있어요.</p>
      <p class="fine">남은 덱 ${v.players[ME].deckCount}장 · 손패 ${v.players[ME].handCount}장 → ${RULES.shuffleRefill}장</p>
      <div class="row2"><button class="btn" data-act="close">그만두기</button><button class="btn primary" data-act="shuffle-go">섞기</button></div></div></div>`;
  }
  if (ui.overlay === 'discard') {
    const p = v.players[ui.discardSide];
    const counts = new Map<string, number>();
    for (const id of p.discard) counts.set(id, (counts.get(id) ?? 0) + 1);
    const rows = [...counts.entries()]
      .map(([id, n]) => {
        const d = getDef(id);
        return `<li><button class="dl${artClass(id)} f-${d.faction}" data-act="zoom" data-id="${id}" aria-label="${esc(d.name)} 크게 보기"></button><span><b>${esc(d.name)}</b>${n > 1 ? ` ×${n}` : ''}<br><small>${esc(kindLine(d))}</small></span></li>`;
      })
      .join('');
    return `<div class="ov"><div class="sheet"><h2>${who(ui.discardSide)}의 매립지 · ${p.discardCount}장</h2>
      <p class="fine">죽거나 사용된 카드가 가는 곳이에요. 덱 섞기의 대가로 버린 카드도 여기로 와요.</p>
      ${rows ? `<ul class="dump-list">${rows}</ul>` : '<p>아직 비어 있어요.</p>'}
      <div class="row2"><button class="btn primary" data-act="close">닫기</button></div></div></div>`;
  }
  if (ui.overlay === 'rules') {
    const rule = DECKS.filter((d) => d.rule)
      .map((d) => `<li><b>${esc(d.name)} 세력 규칙</b> ${esc(d.rule!)}</li>`)
      .join('');
    return `<div class="ov"><div class="sheet"><h2>시험판 규칙</h2><ul>
      <li>시작할 때만 주사위로 선공을 정한다. 이후 턴마다 공수가 바뀐다.</li>
      <li>매 턴 둘 다 소울(기본 ${RULES.baseIncome} + 점거한 땅 수, 최대 ${RULES.soulCap})을 받고 카드를 1장 뽑는다. 라이프 ${RULES.startLife}, 0이 되면 진다.</li>
      <li><b>공격자가 먼저</b> 카드를 놓고, 방어자는 그걸 보고 응수한다. 유닛은 놓는 순간 상대에게도 보인다. <b>전략 카드만 뒷면</b>이다 (투명·홀로그램 기사 위장은 예외).</li>
      <li><b>짝짓기:</b> 공격 쪽 유닛이 왼쪽부터 한 번씩 나선다. 마주 본 칸에 적이 있으면 그 적과, 없으면 <b>적의 가장 왼쪽 유닛</b>과 싸운다. 그래서 가장 왼쪽 유닛이 여러 번 싸울 수 있다.</li>
      <li><b>결투:</b> 양쪽이 동전 ${RULES.coins}개씩 던진다. 공격 쪽은 앞면 수만큼 치고, 방어 쪽은 앞면 수만큼 반격한다(번갈아). 피해 = 공격 − 방어(최소 0). 둘 다 앞면 0이면 아무 일도 없다.</li>
      <li>깎인 체력은 회복되지 않고 다음 턴으로 이어진다. 결투마다 동전을 새로 던진다.</li>
      <li><b>라이프 공격:</b> 적 필드가 비어 있어야 한다. 남은 공격 유닛이 동전과 상관없이 공격력만큼 1회 친다.</li>
      <li>결투는 방어 유닛이 선 칸의 땅에서 벌어지고, 이긴 쪽이 그 땅을 <b>점거</b>한다. 점거 턴이 쌓이면 그 땅에 <b>지물</b>을 세울 수 있다(카드마다 1~4턴).</li>
      <li><b>덱 섞기:</b> 한 턴에 한 번. 손패를 모두 덱에 돌려보내 섞고, 그중 1장을 <b>매립지</b>로 버린 뒤, 손패를 ${RULES.shuffleRefill}장까지 무작위로 다시 채운다. 매립지는 죽거나 사용된 카드가 가는 곳이다.</li>
      <li>쓰러진 플라스틱 유닛은 그 땅에 <b>잔해</b>를 남긴다. 재활용·리바이어던 등이 잔해를 쓴다.</li>
      ${rule}
      </ul><div class="row2"><button class="btn primary" data-act="close">닫기</button></div></div></div>`;
  }
  if (ui.overlay === 'log') {
    return `<div class="ov"><div class="sheet"><h2>기록</h2><ul class="log">${ui.log
      .slice(0, 160)
      .map((l) => `<li>${esc(l)}</li>`)
      .join('')}</ul><div class="row2"><button class="btn primary" data-act="close">닫기</button></div></div></div>`;
  }
  if (ui.overlay === 'over' && v.winner !== null) {
    const win = v.winner === ME;
    return `<div class="ov"><div class="sheet result"><div class="big ${win ? 'win' : 'lose'}">${win ? '승리' : '패배'}</div>
      <p>${v.turn}턴 · 내 라이프 ${Math.max(0, v.players[ME].life)} · 상대 라이프 ${Math.max(0, v.players[AI].life)}</p>
      <div class="row2" style="justify-content:center"><button class="btn" data-act="log">기록</button><button class="btn" data-act="menu">덱 고르기</button><button class="btn primary" data-act="again">다시 하기</button></div></div></div>`;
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
  if (stageIsOpen()) return;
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
  if (!fx || stageIsOpen()) return;
  fx.querySelectorAll('.banner').forEach((b) => b.remove());
  const el = document.createElement('div');
  el.className = 'banner';
  el.innerHTML = `<div class="big">${esc(big)}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), ms / ui.speed);
}

const DELAY: Partial<Record<GameEvent['t'], number>> = {
  turnStart: 900, battleStart: 800, duelStart: 700, reveal: 600, ability: 800, spell: 900, cancel: 800,
  coins: 800, hit: 600, heal: 450, death: 600, summoned: 500, duelEnd: 350, noKill: 650, capture: 500,
  lifeHit: 1300, battleEnd: 400, fatigue: 700, site: 800, debris: 350, used: 600,
};

/** 사건 직후 화면에 유닛이 이미 없으면 바로 앞 화면에서 이름을 찾는다 */
function unitName(v: GameView, r: UnitRef | undefined): string {
  if (!r) return '유닛';
  const u = v.players[r.side].slots[r.slot] ?? ui.prevView?.players[r.side].slots[r.slot];
  return u?.defId ? nameOf(u.defId) : u ? '뒷면 유닛' : '유닛';
}

function eventText(ev: GameEvent, v: GameView): string | null {
  switch (ev.t) {
    case 'dice': return `주사위 ${ev.rolls.map((r) => `${r[0]}:${r[1]}`).join(', ')} → ${who(ev.attacker)} 선공`;
    case 'turnStart': return `── ${ev.turn}턴 · ${who(ev.attacker)} 공격 ──`;
    case 'income': return `${who(ev.side)} 소울 +${ev.amount} → ${ev.souls}`;
    case 'draw': return ev.side === ME && ev.defId ? `뽑음: ${nameOf(ev.defId)}` : null;
    case 'fatigue': return `${who(ev.side)} 덱이 비어 라이프 −${ev.damage}`;
    case 'placed': {
      const n = nameOf(ev.defId);
      if (ev.kind === 'unit') return `${who(ev.side)}: ${ev.target + 1}번 칸에 ${ev.defId ? n : '뒷면 유닛'}`;
      if (ev.kind === 'item') return `${who(ev.side)}: ${ev.target + 1}번 칸에 특수 ${n}`;
      if (ev.kind === 'spell') return `${who(ev.side)}: ${ev.target + 1}번 유닛에 ${ev.defId ? `전략 ${n}` : '뒷면 전략'}`;
      if (ev.kind === 'site') return `${who(ev.side)}: ${CIRCLED[ev.target]} 땅에 지물 ${n}`;
      return `${who(ev.side)}: ${CIRCLED[ev.target]} 땅을 ${n}(으)로`;
    }
    case 'shuffle': return `${who(ev.side)}: 손패 ${ev.returned}장을 덱에 섞음 · ${ev.burned ? nameOf(ev.burned) : '1장'}이(가) 매립지로 · ${ev.drawn}장 다시 뽑음`;
    case 'used': return `${who(ev.side)} ${nameOf(ev.defId)}: ${ev.text}`;
    case 'site': return `${CIRCLED[ev.index]} ${nameOf(ev.defId)}(${who(ev.side)}): ${ev.text}`;
    case 'debris': return `${CIRCLED[ev.index]} 잔해 ${ev.count}개`;
    case 'battleStart': return '전투 시작';
    case 'duelStart': return `결투 · ${CIRCLED[ev.index]} ${nameOf(ev.terrain)} · ${unitName(v, ev.att)} 대 ${unitName(v, ev.dfd)}`;
    case 'reveal': return `${who(ev.ref.side)} ${nameOf(ev.defId)} 공개`;
    case 'spell': return `${who(ev.ref.side)} 전략 ${nameOf(ev.defId)}: ${getDef(ev.defId).text}`;
    case 'cancel': return `${who(ev.ref.side)}의 전략 ${nameOf(ev.defId)}이(가) 해킹으로 무효`;
    case 'ability': return `${unitName(v, ev.ref)}: ${ev.text}`;
    case 'coins': {
      const faces = ev.flips.map((f) => (f ? '앞' : '뒤')).join('') || '없음';
      return `${unitName(v, ev.ref)} 동전 ${faces}${ev.erased ? ` (${ev.erased}개 지워짐)` : ''} → ${ev.strikes}번 ${ev.ref.side === ui.state?.attacker ? '친다' : '반격'}`;
    }
    case 'hit': return `${unitName(v, ev.to)} −${ev.damage} (체력 ${Math.max(0, ev.hp)})${ev.shattered ? ' · 깨짐!' : ''}`;
    case 'heal': return `${unitName(v, ev.ref)} 체력 +${ev.amount}`;
    case 'summoned': return `${who(ev.ref.side)} ${ev.ref.slot + 1}번 칸에 ${nameOf(ev.defId)} 등장`;
    case 'death': return `${who(ev.ref.side)} ${nameOf(ev.defId)} 쓰러짐${ev.to === 'hand' ? ' → 손으로' : ev.to === 'gone' ? ' → 사라짐' : ' → 매립지'}`;
    case 'noKill': return '아무도 쓰러지지 않았다 · 깎인 체력은 남는다';
    case 'duelEnd': return ev.winner === null ? null : `결투 승리: ${who(ev.winner)}`;
    case 'capture': return `${CIRCLED[ev.index]} ${who(ev.side)}의 땅이 됐다`;
    case 'lifeHit': return `라이프 공격! ${unitName(v, ev.ref)} → ${who(ev.ref.side === ME ? AI : ME)} −${ev.damage} (라이프 ${Math.max(0, ev.life)})`;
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
      if (ev.side === ME) ui.status = v.attacker === ME ? '내가 먼저 놓을 차례' : '상대 배치를 보고 응수할 차례';
      else ui.status = '상대가 준비하는 중…';
      break;
    case 'placed':
      if (ev.side === AI) {
        const sel = ev.kind === 'terrain' || ev.kind === 'site' ? tileSel(ev.target) : unitSel({ side: AI, slot: ev.target });
        pop(sel, ev.kind === 'spell' ? '전략?' : nameOf(ev.defId), 'word');
      }
      break;
    case 'shuffle':
      if (ev.side === AI) ui.status = '상대가 덱을 섞었다';
      break;
    case 'used':
      pop(unitSel({ side: ev.side, slot: ev.target }), nameOf(ev.defId), 'word');
      break;
    case 'site':
      pop(tileSel(ev.index), ev.text, 'word');
      break;
    case 'debris':
      pop(tileSel(ev.index), ev.count ? `잔해 ${ev.count}` : '잔해 없음', 'word', 18);
      break;
    case 'battleStart':
      ui.status = '전투 · 공격 유닛이 왼쪽부터 한 번씩';
      banner('전투', '마주 본 적과, 없으면 적의 가장 왼쪽과 싸운다', 1100);
      break;
    case 'duelStart':
      ui.hl = { terrain: ev.index, refs: [ev.att, ev.dfd] };
      ui.status = `결투 · ${CIRCLED[ev.index]} ${nameOf(ev.terrain)}`;
      break;
    case 'reveal':
      pop(unitSel(ev.ref), '공개', 'word');
      if (ui.hl.refs?.length === 2 && ui.hl.terrain !== undefined) ui.status = `${CIRCLED[ui.hl.terrain]} ${unitName(v, ui.hl.refs[0])} 대 ${unitName(v, ui.hl.refs[1])}`;
      break;
    case 'spell':
      pop(unitSel(ev.ref), nameOf(ev.defId), 'word');
      ui.status = `${who(ev.ref.side)} 전략 ${nameOf(ev.defId)}`;
      break;
    case 'cancel':
      pop(unitSel(ev.ref), `${nameOf(ev.defId)} 무효`, 'word');
      break;
    case 'ability':
      pop(unitSel(ev.ref), ev.text.length > 14 ? ev.text.slice(0, 13) + '…' : ev.text, 'word');
      ui.status = `${unitName(v, ev.ref)}: ${ev.text}`;
      break;
    case 'coins': {
      const coins = ev.flips.map((f) => (f ? '●' : '○')).join('') + '×'.repeat(ev.erased);
      pop(unitSel(ev.ref), `${coins} ${ev.strikes}타`, 'coin', -18);
      break;
    }
    case 'hit':
      pop(unitSel(ev.to), ev.damage ? `−${ev.damage}` : '막음', ev.damage ? 'dmg' : 'word');
      if (ev.shattered) pop(unitSel(ev.to), '깨짐!', 'word', 22);
      break;
    case 'heal':
      pop(unitSel(ev.ref), `+${ev.amount}`, 'heal', 16);
      break;
    case 'summoned':
      pop(unitSel(ev.ref), '등장', 'word');
      break;
    case 'death':
      pop(unitSel(ev.ref), ev.to === 'hand' ? '손으로' : '쓰러짐', 'word');
      break;
    case 'noKill':
      ui.status = '아무도 쓰러지지 않았다 · 깎인 체력은 남는다';
      if (ui.hl.refs) for (const r of ui.hl.refs) pop(unitSel(r), '버팀', 'word');
      break;
    case 'duelEnd':
      if (ev.winner !== null) ui.status = `${who(ev.winner)} 승리 · ${CIRCLED[ev.index]}`;
      ui.hl = {};
      break;
    case 'capture':
      pop(tileSel(ev.index), ev.side === ME ? '내 땅' : '상대 땅', 'word');
      break;
    case 'lifeHit':
      ui.hl = { refs: [ev.ref] };
      banner(`라이프 −${ev.damage}`, ev.ref.side === ME ? `상대 필드가 비었다 · 상대 라이프 ${Math.max(0, ev.life)}` : `내 필드가 비었다 · 내 라이프 ${Math.max(0, ev.life)}`, 1300);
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
    ui.prevView = ui.view;
    ui.view = getView(res.frames[i], ME);
    if (ev.t === 'dice') {
      await showDice(ev);
      ui.overlay = null;
    }
    // 화면 표시가 실패해도 게임 진행은 멈추지 않는다
    let line: string | null = null;
    try {
      line = eventText(ev, ui.view);
      if (line) ui.log.unshift(line);
    } catch (err) {
      console.warn('표시 오류', ev, err);
    }
    // 결투 무대: 결투와 라이프 공격은 화면 가운데에서 연출한다
    let staged: number | null = null;
    if (!quiet) {
      try {
        if (stageIsOpen() && !stageKeeps(ev)) {
          stageClose();
          // 다음 결투로 넘어갈 때는 판을 잠깐 보여 준다
          await sleep((ev.t === 'duelStart' || ev.t === 'lifeHit' ? 700 : 300) / ui.speed);
        }
        staged = stageEvent(ev, ui.view, ui.prevView, line);
      } catch (err) {
        console.warn('무대 오류', ev, err);
      }
    }
    try {
      onEvent(ev, ui.view);
    } catch (err) {
      console.warn('표시 오류', ev, err);
    }
    render();
    const d = staged ?? (ev.t === 'placed' ? (ev.side === AI ? 420 : 0) : (DELAY[ev.t] ?? 0));
    if (d && !quiet) await sleep(d / ui.speed);
  }
  if (stageIsOpen()) stageClose();
  ui.state = res.state;
  ui.prevView = null;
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
  const res = createGame([ui.myDeck, ai], seed, { bonus: true });
  Object.assign(ui, { screen: 'game', state: res.state, log: [], busy: true, hl: {}, overlay: null, selected: null, info: null, err: '', status: '', prevView: null });
  ui.view = getView(res.frames[0], ME);
  stageReset();
  $app.innerHTML = '';
  render();
  try {
    await play(res);
    await runAI();
  } finally {
    ui.busy = false;
    render();
  }
}

function tryAction(a: Action): void {
  const err = checkAction(ui.state!, ME, a);
  if (err) {
    ui.err = err;
    render();
    return;
  }
  const res = applyAction(ui.state!, ME, a);
  ui.prevView = ui.view;
  for (const ev of res.events) {
    const line = eventText(ev, getView(res.state, ME));
    if (line) ui.log.unshift(line);
  }
  const used = res.events.find((e) => e.t === 'used');
  ui.status = used && used.t === 'used' ? `${nameOf(used.defId)}: ${used.text}` : '';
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
  try {
    await play(applyAction(ui.state!, ME, { type: 'ready' }));
    await runAI();
  } finally {
    ui.busy = false;
    render();
  }
}

$app.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'pick-my') { ui.myDeck = el.dataset.id!; render(); return; }
  if (act === 'pick-ai') { ui.aiDeck = el.dataset.id!; render(); return; }
  if (act === 'start' || act === 'again') { void startGame(); return; }
  if (act === 'menu') { stageReset(); ui.screen = 'select'; ui.overlay = null; ui.state = null; render(); return; }
  if (act === 'dice-go') { const d = ui.dice; if (d && !d.rolling) { ui.dice = null; d.done(); } return; }
  if (act === 'rules' || act === 'log') { ui.overlay = act; render(); return; }
  if (act === 'zoom') { e.stopPropagation(); ui.zoom = el.dataset.id!; ui.overlay = 'card'; render(); return; }
  if (act === 'discard') { ui.discardSide = Number(el.dataset.side) as Side; ui.overlay = 'discard'; render(); return; }
  if (act === 'close') { ui.overlay = ui.state?.phase === 'over' ? 'over' : null; ui.zoom = null; render(); return; }
  if (act === 'speed') { ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1; render(); return; }
  if (act === 'ready') { void doReady(); return; }
  if (act === 'shuffle') { if (canAct()) { ui.overlay = 'shuffle'; render(); } return; }
  if (act === 'shuffle-go') { ui.overlay = null; if (canAct()) tryAction({ type: 'shuffle' }); return; }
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
hot?.snapshot?.(() => ({ v: 2, myDeck: ui.myDeck, aiDeck: ui.aiDeck, state: ui.busy ? null : ui.state, log: ui.log.slice(0, 60) }));

function boot(data: unknown): void {
  const d = (data ?? {}) as { v?: number; myDeck?: string; aiDeck?: string; state?: GameState | null; log?: string[] };
  const known = (id?: string) => !!id && (id === 'random' || DECKS.some((x) => x.id === id));
  if (known(d.myDeck) && d.myDeck !== 'random') ui.myDeck = d.myDeck!;
  if (known(d.aiDeck)) ui.aiDeck = d.aiDeck!;
  // 엔진 v0.2 이전에 저장된 판은 이어 하지 않는다
  if (d.v === 2 && d.state && d.state.phase === 'prep') {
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
