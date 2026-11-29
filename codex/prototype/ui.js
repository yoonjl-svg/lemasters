'use strict';
const app = document.getElementById('game');
const rules = document.getElementById('help');
document.getElementById('rules').onclick=()=>rules.showModal();
document.getElementById('close').onclick=()=>rules.close();

const {cards,decks,lanes} = Duel;
const artById = {}; // Optional illustration URLs keyed by card ID.
let game=null, screen='lobby', mode='practice', deckChoices=['mixed','light'];
let selected=null, notice='';
const playerName = i => mode==='practice'?(i===0?'나':'연습 상대'):(i+1)+'P';
const phaseName = () => game.phase==='attack'?'공격 준비':'방어 준비';

function cardView(id,index) {
  const c=cards[id], preview=index===undefined;
  const tag=preview?'article':'button';
  const attrs=preview?'':' data-hand="'+index+'" aria-pressed="'+(selected===index)+'"';
  const stats=c.type==='유닛'?'공 '+c.atk+' · 방 '+c.def+' · 체 '+c.hp:'';
  return '<'+tag+attrs+' class="card '+(c.faction==='빛'?'light':'metal')+'">'+
    '<span class="card-top"><span>'+c.faction+' · '+c.type+'</span><span class="cost" aria-label="소울 비용 '+c.cost+'">'+c.cost+'</span></span>'+
    '<strong>'+c.name+'</strong><span class="art" aria-hidden="true">'+(artById[id]?'<img src="'+artById[id]+'" alt="">':'')+'</span>'+
    '<span class="text">'+c.text+'</span><span class="stats">'+stats+'</span></'+tag+'>';
}
function deckPicker(p) {
  return '<label>'+(mode==='practice'&&p===0?'내':playerName(p))+' 덱<select data-deck="'+p+'">'+Object.entries(decks).map(([id,d])=>
    '<option value="'+id+'" '+(deckChoices[p]===id?'selected':'')+'>'+d.name+'</option>').join('')+'</select></label>';
}
function lobby() {
  const featured=decks[deckChoices[0]].open.slice(1);
  return '<section class="lobby"><h1>카드 결투</h1><p class="desc">지형에서 소울을 얻고, 유닛과 전술을 조합해 상대 덱을 먼저 소진시키세요.</p>'+
    '<div class="setup"><div><h2>대전 방식</h2><div class="mode">'+
    '<button class="line" data-mode="practice" aria-pressed="'+(mode==='practice')+'">혼자 연습</button>'+
    '<button class="line" data-mode="local" aria-pressed="'+(mode==='local')+'">한 기기로 2인 대전</button></div>'+
    '<div class="selects">'+deckPicker(0)+deckPicker(1)+'</div><button class="primary wide" id="start">'+
    (mode==='practice'?'연습 대전 시작':'두 사람 대전 시작')+'</button></div>'+
    '<div><h2>첫 손패에 들어오는 유닛</h2><div class="preview-cards">'+featured.map(id=>cardView(id)).join('')+'</div></div></div></section>';
}
function board(p, own) {
  const player=game.players[p], attacking=game.attacker===p;
  const names=[...new Set(player.lands.map(id=>cards[id].faction))].join('·');
  const targets=own&&selected!==null?Duel.validTargets(game,selected):[];
  const slots=lanes.map(i=>{
    const u=player.field[i], declared=attacking&&game.attacking[i];
    const tag=own?'button':'div';
    const classes=['slot',!u?'empty':'',declared?'attack':'',targets.includes(i)?'target':''].filter(Boolean).join(' ');
    let content='<small>'+ (i+1)+'열'+(declared?' · 출격':'')+'</small>';
    if (u) {
      const s=Duel.stats(game,p,i);
      content+='<b>'+cards[u.id].name+'</b><small>공 '+s.atk+' · 방 '+s.def+' · 체 '+s.hp+'</small>';
      if (u.gear) content+='<small>'+cards[u.gear].name+'</small>';
      if (!Duel.canStrike(game,p,i))content+='<small class="mark">이번 턴 휴식</small>';
      if(own && player.tactic?.lane===i)content+='<small class="mark">'+cards[player.tactic.id].name+' 예약</small>';
    } else content+='<small>'+(targets.includes(i)?'여기에 소환':'빈 전열')+'</small>';
    return '<'+tag+' class="'+classes+'" '+(own?'data-lane="'+i+'"':'')+'>'+content+'</'+tag+'>';
  }).join('');
  return '<section class="board '+(own?'own':'')+'"><div class="board-head"><b>'+playerName(p)+' · '+decks[player.deckId].name+'</b>'+
    '<span>남은 덱 <b>'+player.pile.length+'</b></span></div><div class="player-info">'+names+' 지형 '+player.lands.length+' · '+
    (own?'소울 <b>'+player.soul+'</b> · ':'')+'손패 '+player.hand.length+'장</div><div class="slots">'+slots+'</div></section>';
}
function instruction() {
  if(notice)return notice;
  if (selected!==null) {
    const p=game.players[Duel.actor(game)], c=cards[p.hand[selected]];
    const problem=Duel.issue(game,selected);
    if(problem)return problem;
    if (!Duel.validTargets(game,selected).length) return '지금 이 카드를 놓을 수 있는 칸이 없습니다.';
    if(c.type==='지형')return '지형 설치를 눌러 이번 턴부터 소울을 1 늘리세요.';
    if(c.type==='유닛')return c.name+'을 소환할 내 빈 전열을 누르세요.';
    if(c.type==='전술')return c.name+'을 예약할 내 유닛을 누르세요. 상대에게는 효과와 대상이 숨겨집니다.';
    return c.name+'을 장착할 내 유닛을 누르세요.';
  }
  return game.phase==='attack'?'손패를 눌러 카드를 내세요. 내 전열의 유닛을 누르면 출격을 선택하거나 취소합니다.':
    '상대의 출격 열을 확인하세요. 같은 열의 준비된 아군이 자동으로 방어합니다.';
}
function planning() {
  const p=Duel.actor(game), hand=game.players[p].hand;
  const selectedLand=selected!==null && cards[hand[selected]].type==='지형';
  const showLand=selectedLand && Duel.validTargets(game,selected).includes(-1);
  return '<div class="status"><span>제 '+game.round+'턴</span><span>'+playerName(game.attacker)+' 공격 · '+playerName(1-game.attacker)+' 방어</span></div>'+
    '<h1 class="headline">'+playerName(p)+' · '+phaseName()+'</h1>'+board(1-p,false)+board(p,true)+
    '<div class="instruction" role="status">'+instruction()+'</div>'+
    (selected!==null?'<div class="choicebar">'+(showLand?'<button class="primary" id="land">지형 설치</button>':'')+
    '<button class="line" id="cancel">선택 해제</button></div>':'')+
    '<h2 class="section-title">내 손패</h2><div class="hand">'+(hand.length?hand.map(cardView).join(''):'<span class="muted">손패가 비었습니다.</span>')+
    '</div><div class="controls"><button class="primary" id="lock">'+(game.phase==='attack'?
    (game.attacking.some(Boolean)?'공격 선언 · '+game.attacking.filter(Boolean).length+'열':'공격 없이 넘기기'):'방어 확정 · 전투 진행')+'</button></div>';
}
function handoff() {
  const name=playerName(Duel.actor(game));
  return '<section class="interlude"><h1>'+name+' 차례</h1><p class="desc">제 '+game.round+'턴 · '+phaseName()+
    '<br>기기를 건네고 상대의 시야에서 손패를 여세요.</p><button class="primary" id="ready">'+name+' 손패 열기</button></section>';
}
function results() {
  const ended=game.phase==='end';
  const title=ended?(game.winner==='draw'?'무승부':playerName(game.winner)+' 승리'):'전투 결과';
  const lines=game.log.map(l=>'<li><b>'+(l.lane===null?'':(l.lane+1)+'열 · ')+l.title+'</b><small>'+l.detail+'</small></li>').join('');
  return '<div class="status">제 '+game.round+'턴</div><h1 class="headline">'+title+'</h1><p class="desc">'+
    (ended?'남은 덱으로 승패가 결정됐습니다.':'다음 턴에는 공격과 방어를 교대합니다.')+'</p>'+
    '<p class="section-title">'+game.players.map((p,i)=>playerName(i)+' 덱 '+p.pile.length+'장').join(' · ')+'</p>'+
    '<ul class="report">'+lines+'</ul><button class="primary wide" id="'+(ended?'lobby':'next')+'">'+(ended?'다시 대전 준비':'다음 턴')+'</button>';
}
function render(){
  const views={lobby,plan:planning,handoff,result:results};
  app.innerHTML=views[screen]();
}
function enterPhase() {
  selected=null;notice='';
  if(mode==='practice'&&['attack','defend'].includes(game.phase)&&Duel.actor(game)===1)Duel.practiceTurn(game);
  if (['result','end'].includes(game.phase))screen='result';
  else screen=mode==='local'?'handoff':'plan';
  render();window.scrollTo(0,0);
}
function place(lane) {
  if (selected===null)return;
  const p=Duel.actor(game), id=game.players[p].hand[selected];
  if(Duel.play(game,selected,lane)){
    const c=cards[id];
    notice=c.name+(c.type==='지형'?' 설치 · 남은 소울 '+game.players[p].soul:
      ' · '+(lane+1)+'열 '+({유닛:'소환',장비:'장착',전술:'예약'})[c.type]);
    if(c.type==='유닛' && game.phase==='attack')notice+=' · 출격하려면 그 유닛을 한 번 더 누르세요.';
    selected=null;
  } else notice='이 칸에 낼 수 없습니다. '+(Duel.issue(game,selected)||'표시된 내 전열을 선택하세요.');
}
app.addEventListener('change', e=>{
  if(screen==='lobby'&&e.target.matches('select[data-deck]')){
    deckChoices[Number(e.target.dataset.deck)]=e.target.value;render();
  }
});
app.addEventListener('click', e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.mode){mode=b.dataset.mode;render();return;}
  if(b.id==='start'){game=Duel.newGame(...deckChoices);enterPhase();return;}
  if(b.id==='lobby'){game=null;screen='lobby';render();window.scrollTo(0,0);return;}
  if(b.id==='ready'){screen='plan';render();return;}
  if(b.id==='next'){Duel.nextTurn(game);enterPhase();return;}
  if(screen!=='plan')return;
  if(b.id==='lock'){Duel.finishPreparation(game);enterPhase();return;}
  notice='';
  if(b.id==='land')place(-1);
  if(b.id==='cancel')selected=null;
  if(b.hasAttribute('data-hand')){
    const i=Number(b.dataset.hand);selected=selected===i?null:i;
  }
  if(b.hasAttribute('data-lane')){
    const i=Number(b.dataset.lane);
    if(selected!==null)place(i);
    else if(!Duel.toggleAttack(game,i))notice=game.phase==='defend'?'방어는 자동입니다. 손패에서 지원 카드를 선택할 수 있습니다.':'소환된 아군 유닛을 선택하세요.';
  }
  render();
  if(b.hasAttribute('data-hand') && selected!==null && window.innerWidth<=650)
    app.querySelector('.board.own').scrollIntoView({block:'start'});
});
render();
