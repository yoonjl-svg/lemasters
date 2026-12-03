'use strict';
const app=document.getElementById('game');
const settings=document.getElementById('settings');
const help=document.getElementById('help');
const {cards,decks,lanes}=Duel;
const factions={
  '월':{key:'moon',mark:'月'}, '화':{key:'fire',mark:'火'}, '수':{key:'water',mark:'水'}
};
const laneNames=['좌익','중앙','우익'];
const artVersions={archivist:9,heir:9,lancer:9,zarathustra:9,rivet:9,crypt:9,mallet:9};
const artById=Object.fromEntries(Object.keys(cards).map(id=>[id,'art/'+id+'.webp?v='+(artVersions[id]||5)]));
let mode='practice', choices=[], game, screen, selected=null, notice='';
let exchange=0, moment='ready', timers=[];
const pname=p=>mode==='practice'?(p===0?'나':'연습 상대'):(p+1)+'P';
const deckFaction=p=>cards[decks[game.players[p].deckId].home].faction;
const factionKey=id=>factions[cards[id].faction].key;
const pips=[
  [],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]
];
function die(face,kind='ivory',rolling=false){
  const surface=n=>Array.from({length:9},(_,i)=>'<i class="'+(pips[n].includes(i)?'on':'')+'"></i>').join('');
  if(rolling)return '<span class="dice-space '+kind+'" role="img" aria-label="주사위 굴리는 중"><span class="cube">'+
    [1,2,3,4,5,6].map(n=>'<span class="surface s'+n+'">'+surface(n)+'</span>').join('')+'</span></span>';
  return '<span role="img" aria-label="'+face+'눈" class="die '+kind+'">'+surface(face)+'</span>';
}
function plate(id){
  const url = artById[id];
  if (!url) return '<span class="art" aria-hidden="true"></span>';
  return '<span class="art illustrated" aria-hidden="true"><img alt="" src="'+url+'"></span>';
}
function card(id,index){
  const c=cards[id];
  return '<button data-hand="'+index+'" class="hand-card '+factionKey(id)+'" aria-pressed="'+(selected===index)+'">'+
    '<span class="cardhead"><span>'+c.faction+' · '+(c.trait?c.trait+' ':'')+c.type+'</span><b>'+c.cost+'</b></span>'+plate(id)+
    '<strong>'+c.name+'</strong><span class="cardnote">'+(c.type==='유닛'?'공 '+c.atk+' · 방 '+c.def+' · 체 '+c.hp:c.type)+'</span></button>';
}
function newMatch(){
  clearTimers();game=Duel.newGame(...choices);selected=null;notice='';exchange=0;
  if(mode==='practice')Duel.toggleAttack(game,1);
  enterPhase();
}
function clearTimers(){timers.forEach(clearTimeout);timers=[];}
function schedule(fn,ms){timers.push(setTimeout(fn,ms));}
const lore={
  moon:{pitch:'혈흔을 모으고, 드라큘라가 나설 때를 정하세요.'},
  fire:{pitch:'눈금을 뒤집어 상대가 계산한 교전 결과를 바꾸세요.'},
  water:{pitch:'아리아드네를 파수장 옆에 놓아 공격과 방어를 함께 높이세요.'}
};
let draftMode='practice',draft=[null,null],enemyChoice='random',catalogKey='moon',zoomId=null;
const catalog=document.getElementById('catalog');
const cardTypes=['지형','유닛','장비','전술'];
function factionButtons(side){
  return '<div class="oaths">'+Object.entries(decks).map(([k,d])=>'<button type="button" data-oath="'+k+'" data-side="'+side+'" aria-pressed="'+(draft[side]===k)+'" aria-label="'+d.name+' 세력 선택 · '+d.region+'" class="oath '+k+'">'+plate(d.vanguard)+'<span class="oath-copy"><small>'+factions[d.name].mark+' · '+d.style+'</small><b>'+d.region+'</b><span>'+lore[k].pitch+'</span></span><span class="choice-tick" aria-hidden="true">'+(draft[side]===k?'◆':'◇')+'</span></button>').join('')+'</div>';
}
function pickup(){
  const ready=draft[0] && (draftMode==='practice'||draft[1]);
  return '<div class="folio-head"><span class="kicker">LE MASTERS · 괴이 결투</span><h1>세력을 선택하세요</h1><p>한 세력을 고르면 그 세력의 카드 40장으로 끝까지 싸웁니다.</p></div>'+
    '<section class="pick-block"><div class="pick-head"><h2>'+(draftMode==='practice'?'나의 세력':'1P 세력')+'</h2><div class="mode-switch" aria-label="대전 방식">'+['practice','local'].map((m,i)=>'<button data-lobby-mode="'+m+'" aria-pressed="'+(draftMode===m)+'">'+['혼자 연습','한 기기 2인'][i]+'</button>').join('')+'</div></div>'+factionButtons(0)+'</section>'+
    (draftMode==='local'?'<section class="pick-block"><div class="pick-head"><h2>2P 세력</h2></div>'+factionButtons(1)+'</section>':'')+
    '<div class="start-bar">'+(draftMode==='practice'?'<label for="enemy">연습 상대</label><select id="enemy"><option value="random">다른 세력 중 무작위</option>'+Object.entries(decks).map(([k,d])=>'<option value="'+k+'" '+(enemyChoice===k?'selected':'')+'>'+d.name+' · '+d.style+'</option>').join('')+'</select>':'<span class="muted">각자 세력을 고른 뒤 기기를 번갈아 사용합니다.</span>')+
    '<button id="browse" class="browse">카드 도감 보기</button><button id="begin" class="primary" '+(ready?'':'disabled')+'>'+(draft[0] && draftMode==='practice'?decks[draft[0]].name+' 세력으로 대전 시작':'대전 시작')+'</button></div>';
}
function artAlt(id){return '<img src="'+artById[id]+'" alt="" decoding="async">';}
function showCatalog(k){
  catalogKey=k;zoomId=null;drawCatalog();if(!catalog.open)catalog.showModal();
}
function drawCatalog(){
  const d=decks[catalogKey];
  if(zoomId){
    const c=cards[zoomId];catalog.innerHTML='<div class="catalog-top"><h2 id="catalog-title">'+c.name+'</h2><button data-exit>닫기</button></div><div class="zoom '+catalogKey+'"><div class="zoom-plate illustrated">'+artAlt(zoomId)+'</div><section><span class="kicker">'+d.name+' 세력 · '+c.type+' · '+d.counts[zoomId]+'장</span><h3>'+c.name+'</h3>'+(c.sourceTitle?'<p>'+(zoomId==='zarathustra'?'다른 이름':'도상')+' · '+c.sourceTitle+'</p>':'')+'<p>비용 '+c.cost+' 소울'+(c.type==='유닛'?' · 공격 '+c.atk+' · 방어 '+c.def+' · 체력 '+c.hp:'')+'</p><p>'+c.text+'</p><button data-return>목록으로</button></section></div>';return;
  }
  catalog.innerHTML='<div class="catalog-top"><div><span class="kicker">LE MASTERS · 첫 세트</span><h2 id="catalog-title">세력 카드 도감</h2></div><button data-exit>닫기</button></div><div class="catalog-tabs">'+Object.entries(decks).map(([k,x])=>'<button data-book="'+k+'" aria-pressed="'+(k===catalogKey)+'">'+factions[x.name].mark+' '+x.name+'</button>').join('')+'</div><p class="catalog-info">'+d.region+' · '+d.style+' · '+Object.keys(d.counts).length+'종 '+Object.values(d.counts).reduce((sum,n)=>sum+n,0)+'장 · <a href="illustrations/?view=new">신규 유닛 4종 보기</a> · <a href="illustrations/?view=revised">수정 원화 7종 보기</a> · <a href="illustrations/folio/">원화 모아보기</a></p>'+
  cardTypes.map(type=>{const group=Object.entries(d.counts).filter(([id])=>cards[id].type===type);return '<section class="book-section"><h3>'+type+' <small>'+group.reduce((t,x)=>t+x[1],0)+'장</small></h3><div class="book-grid">'+group.map(([id,n])=>{const c=cards[id];return '<button class="book-card '+catalogKey+'" data-zoom="'+id+'" aria-label="'+c.name+' 크게 보기">'+plate(id)+'<span><small>비용 '+c.cost+' · '+n+'장</small><strong>'+c.name+'</strong>'+(type==='유닛'?'<i>공 '+c.atk+' · 방 '+c.def+' · 체 '+c.hp+'</i>':'')+'<span>'+c.text+'</span></span></button>';}).join('')+'</div></section>';}).join('');
}
catalog.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-exit')){catalog.close();return;}
  if(b.dataset.book)showCatalog(b.dataset.book);
  if(b.dataset.zoom){zoomId=b.dataset.zoom;drawCatalog();}
  if(b.hasAttribute('data-return')){const prev=zoomId;showCatalog(catalogKey);catalog.querySelector('[data-zoom="'+prev+'"]')?.focus();return;}
  catalog.scrollTop=0;
  if(b.dataset.zoom)catalog.querySelector('[data-return]')?.focus({preventScroll:true});
  if(b.dataset.book)catalog.querySelector('[data-book="'+catalogKey+'"]')?.focus({preventScroll:true});
});
function lobby(){
  clearTimers();game=null;screen='lobby';draft=[null,null];draftMode=mode;enemyChoice='random';selected=null;notice='';render();scrollToArenaTop();
}
document.getElementById('library').onclick=()=>showCatalog((screen==='lobby'?draft[0]:choices[0])||'moon');
document.getElementById('setup').onclick=()=>settings.showModal();
settings.addEventListener('click',e=>{
  const id=e.target.closest('button')?.id;
  if(id==='keep')settings.close();
  if(id==='restart'){settings.close();lobby();}
});
document.getElementById('rules').onclick=()=>help.showModal();
document.getElementById('help-close').onclick=()=>help.close();
app.addEventListener('change',e=>{if(e.target.id==='enemy')enemyChoice=e.target.value;});
function title(heading,sub){
  return '<div class="heading"><div><span class="kicker">'+sub+'</span><h1>'+heading+'</h1></div>'+
    '<div class="turn"><small>TURN</small><b>'+String(game.round).padStart(2,'0')+'</b></div></div>';
}
function slot(p,lane,own,targets){
  const player=game.players[p], u=player.field[lane], called=p===game.attacker&&game.attacking[lane];
  const tag=own?'button':'div', target=targets.includes(lane);
  const cls=['slot',u?factionKey(u.id):'empty',called?'attack':'',target?'target':''].join(' ');
  let inner='<span class="lanename">'+laneNames[lane]+(Duel.storyResumes(game,lane)?' · 교전 재개':called?' · 출격':'')+'</span>';
  if(u){
    const s=Duel.stats(game,p,lane);
    if(artById[u.id]) inner+=plate(u.id);
    inner+='<strong>'+cards[u.id].name+'</strong><small class="numbers">공 '+s.atk+' · 방 '+s.def+' · 체 '+s.hp+'</small>';
    if(u.id==='nike')inner+='<small>공격·반격 없음</small>'+(lane===1?'<small>날개 · 좌 '+((u.spentWings&1)?'사용함':'1회')+' / 우 '+((u.spentWings&4)?'사용함':'1회')+'</small>':'');
    if(Duel.wingGuard(player.field,lane))inner+='<small>니케의 보호</small>';
    if(u.id==='scheherazade')inner+='<small>'+ (u.storySpent?'이야기 사용함':'이야기 1회')+'</small>';
    if(u.gear)inner+='<small>'+cards[u.gear].name+'</small>';
    if(own&&player.tactic?.lane===lane)inner+='<small class="flag">전술 예약</small>';
  }else inner+='<strong>'+(target?'여기에 소환':'빈 전열')+'</strong>';
  return '<'+tag+' class="'+cls+'" '+(own?'data-lane="'+lane+'"':'')+'>'+inner+'</'+tag+'>';
}
function board(p,own){
  const d=game.players[p], fac=deckFaction(p), f=factions[fac];
  const targets=own&&selected!==null?Duel.validTargets(game,selected):[];
  return '<section class="army '+f.key+(own?' own':'')+'"><div class="army-bar"><span class="crest">'+f.mark+'</span>'+
    '<div class="army-name"><b>'+decks[d.deckId].name+'</b><small>'+pname(p)+' · '+(p===game.attacker?'공격':'방어')+'</small></div>'+
    '<div class="resources"><span>덱 <b>'+d.pile.length+'</b></span><span>손패 '+d.hand.length+'</span>'+
    (own?'<span>소울 <b>'+d.soul+'</b></span>':'')+(d.deckId==='moon'?'<span>혈흔 '+d.blood+'</span>':'')+'</div></div>'+
    '<div class="slots">'+lanes.map(i=>slot(p,i,own,targets)).join('')+'</div></section>';
}
function actionHint(){
  if(notice)return notice;
  const p=game.players[Duel.actor(game)];
  if(selected!==null){
    const c=cards[p.hand[selected]], err=Duel.issue(game,selected);
    return err||(!Duel.validTargets(game,selected).length?'지금 낼 수 있는 전열이 없습니다.':
      c.type==='지형'?'지형 설치를 눌러 효과를 적용하세요.':c.type==='유닛'?'소환할 내 빈 전열을 누르세요.':'적용할 내 유닛을 누르세요.');
  }
  return game.phase==='attack'?'출격할 아군을 누르세요. 맞은편이 비어 있으면 상대 덱을 직접 공격합니다.':'출격 표시를 보고 막을 열에 유닛을 놓으세요.';
}
function consoleView(){
  const attacking=game.phase==='attack',num=game.attacking.filter(Boolean).length;
  const c=selected===null?null:cards[game.players[Duel.actor(game)].hand[selected]];
  return '<aside class="console"><div class="console-inner"><h2>'+(c?c.name:'교전 주사위')+'</h2>'+
    (c?'<p class="card-detail">'+c.text+'<br>현재 비용 '+Duel.costFor(game.players[Duel.actor(game)],c)+' 소울</p>':'<div class="dice-tray idle" aria-label="공격과 반격 주사위 예시">'+
      die(5)+die(3,'red')+'</div><div class="scale"><span>1–3눈 <b>기본</b></span><span>4–5눈 <b>+1</b></span><span>6눈 <b>+2</b></span></div>')+
    '<p class="hint" role="status">'+actionHint()+'</p>'+
    (c?'<div class="modes">'+(c.type==='지형'&&Duel.validTargets(game,selected).includes(-1)?'<button id="land" class="primary">지형 설치</button>':'')+
    '<button id="cancel">선택 해제</button></div>':'')+
    '<button class="primary wide" id="lock">'+(attacking?(num?'공격 선언 · '+num+'개 열':'공격 없이 넘기기'):'방어 확정')+'</button></div></aside>';
}
function planning(){
  const p=Duel.actor(game);
  return title('괴이 결투',mode==='practice'?'연습 대전':'한 기기 2인 대전')+
    '<div class="tablegrid"><div class="arena">'+board(1-p,false)+'<div class="seam"><span>◆</span><b>'+
    (game.phase==='attack'?'공격 준비':'방어 준비')+'</b><span>◆</span></div>'+board(p,true)+'</div>'+
    consoleView()+'</div><div class="handhead"><h2>내 손패</h2><span>'+game.players[p].hand.length+'장</span></div>'+
    '<div class="hand">'+(game.players[p].hand.map(card).join('')||'<p>손패가 비었습니다.</p>')+'</div>';
}
function handoff(){
  const p=Duel.actor(game);
  return title('기기를 건네세요','한 기기 2인 대전')+'<section class="pass"><h2>'+pname(p)+' · '+
  (game.phase==='attack'?'공격 준비':'방어 준비')+'</h2><p>상대가 화면을 볼 수 없을 때 손패를 여세요.</p>'+
  '<button id="ready" class="primary">'+pname(p)+' 손패 열기</button></section>';
}
function duelFigure(side,role,damage,hit,wasTargeted=true){
  const c=cards[side.id], f=factions[c.faction];
  const hp=hit?Math.max(0,side.hp-damage):side.hp;
  return '<div class="fighter '+f.key+' '+role+(hit&&wasTargeted&&damage>0?' struck':'')+(hit&&!hp?' fallen':'')+'"><span class="cardhead">'+c.faction+' · '+
    (role==='striker'?'공격':side.id==='nike'?'방어':'반격')+'</span>'+plate(side.id)+'<h3>'+c.name+'</h3><div class="hitstats">공 '+(moment==='roll'?side.baseAtk:side.atk)+' · 방 '+(moment==='roll'?'…':side.def)+' · 체 '+hp+'</div>'+
    (hit&&wasTargeted?'<strong class="damage">'+(damage?'−'+damage:'방어')+'</strong>':'')+'</div>';
}
function breakdown(x){
  if(!x)return '';
  if(x.id==='nike')return '니케 · 같은 열을 방어하며 반격하지 않습니다.';
  const extra=x.atk-x.baseAtk-x.dieBonus;
  return cards[x.id].name+' · '+x.raw+'눈'+(x.face!==x.raw?' → '+x.face+'눈':'')+(x.judgment?' · 불의 심판':'')+
    ' · 공격 '+x.baseAtk+' + 주사위 '+x.dieBonus+(extra?' + 효과 '+extra:'')+' = '+x.atk+
    (x.tactic?' · '+cards[x.tactic].name:'')+(x.bloodGain?' · 혈흔 +'+x.bloodGain:'');
}
function rollReady(){
  return title('교전 개시','양측 준비 완료')+'<section class="clash ready"><div class="clash-top"><b>'+game.attacking.map((x,i)=>x?laneNames[i]:null).filter(Boolean).join(' · ')+'</b><span>공격 선언</span></div>'+
    '<div class="dice-tray grand">'+die(5)+die(3,'red')+'</div><h2>주사위를 굴리세요</h2><p class="muted">각 열의 공격과 반격을 한 번에 판정합니다.</p>'+
    '<button class="primary" id="roll">주사위 굴리기</button></section>';
}
function combat(){
  const ev=game.events[exchange], hit=moment==='hit' || moment==='done';
  const rolling=moment==='roll', final=moment==='done';
  const {attack,defense}=ev;
  return title('전투 판정',pname(game.attacker)+' 공격')+'<section class="clash '+(ev.story==='paused'?'story-paused':moment)+' effect-'+factionKey(attack.id)+'"><div class="clash-top"><b>'+laneNames[ev.lane]+' 교전</b>'+
    '<span>'+(ev.story==='resumed'?'이야기 재개 · ':'')+(exchange+1)+' / '+game.events.length+'</span></div><div class="fighters">'+duelFigure(attack,'striker',ev.counter,hit&&ev.story!=='paused',!!defense)+
    '<div class="versus">×</div>'+(defense?duelFigure(defense,'guard',ev.damage,hit&&ev.story!=='paused'):
    '<div class="fighter deckpile guard '+(hit?'struck':'')+'"><span>방어 덱</span><h3>직접 타격</h3><strong>'+(hit?ev.deckAfter:ev.deckBefore)+'장</strong>'+
    (hit?'<b class="damage">−'+ev.damage+'</b>':'')+'</div>')+'</div><div class="dice-tray">'+
    '<div>'+die(attack.face,'ivory',rolling)+'<small>공격</small></div>'+(defense&&defense.id!=='nike'?'<div>'+die(defense.face,'red',rolling)+'<small>반격</small></div>':'')+'</div>'+
    '<div class="math" aria-live="polite">'+(rolling?'주사위가 구르는 중…':'<p>'+breakdown(attack)+'</p>'+(defense?'<p>'+breakdown(defense)+'</p>':'')+(hit?(ev.story==='paused'?'<p>끝나지 않은 이야기 · 양쪽 모두 피해 없이 멈춥니다. 다음 턴에 다시 굴립니다.</p>':defense?'<p>타격 '+attack.atk+' − 방어 '+defense.def+(ev.protection?' − 니케의 보호 '+ev.protection:'')+' → 피해 '+ev.damage+' · 반격 '+defense.atk+' − 방어 '+attack.def+' → 피해 '+ev.counter+'</p>':'<p>방어 덱 '+ev.deckBefore+'장 → '+ev.deckAfter+'장</p>') : ''))+'</div>'+
    (final?'<button class="primary" id="result">전투 결과 보기</button>':'<button id="skip">연출 건너뛰기</button>')+'</section>';
}
function results(){
  const ended=game.phase==='end';
  return title(ended?(game.winner==='draw'?'무승부':pname(game.winner)+' 승리'):'전투 결과',ended?'대전 종료':'교전 종료')+
    '<div class="summary"><div class="totals">'+game.players.map((p,i)=>'<div><small>'+pname(i)+' · '+decks[p.deckId].name+'</small><b>덱 '+p.pile.length+'장</b></div>').join('')+'</div>'+
    '<ul class="report">'+game.log.map(l=>'<li><small>'+(l.lane===null?'전투':laneNames[l.lane])+'</small><b>'+l.title+'</b><span>'+l.detail+'</span></li>').join('')+'</ul>'+
    '<div class="modes">'+(game.events.length?'<button id="replay">교전 다시 보기</button>':'')+
    '<button class="primary" id="'+(ended?'rematch':'next')+'">'+(ended?'같은 덱으로 재대전':'다음 턴')+'</button></div></div>';
}
function render(){
  document.getElementById('setup').hidden=screen==='lobby';
  const views={lobby:pickup,plan:planning,handoff,roll:rollReady,combat,result:results};
  app.innerHTML=views[screen]();
}
function scrollToArenaTop(){window.scrollTo(0,0);}
function enterPhase(){
  selected=null;notice='';
  if(mode==='practice' && ['attack','defend'].includes(game.phase) && Duel.actor(game)===1)Duel.practiceTurn(game);
  if(game.phase==='roll' && !game.attacking.some(Boolean))Duel.resolveCombat(game);
  if(game.phase==='roll')screen='roll';
  else if(['result','end'].includes(game.phase))screen='result';
  else screen=mode==='local'?'handoff':'plan';
  scrollToArenaTop();render();
}
function animateExchange(){
  clearTimers();screen='combat';moment='roll';render();
  const short=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  schedule(()=>{moment='landed';render();},short?80:780);
  schedule(()=>{moment='hit';render();},short?250:1450);
  schedule(()=>{
    if(exchange+1<game.events.length){exchange++;animateExchange();}
    else{moment='done';render();}
  },short?950:2950);
}
function place(lane){
  if(selected===null)return;
  const c=cards[game.players[Duel.actor(game)].hand[selected]];
  if(!Duel.play(game,selected,lane)){notice=Duel.issue(game,selected)||'표시된 내 전열을 선택하세요.';return;}
  selected=null;notice=c.name+' · '+(lane===-1?'지형 설치':laneNames[lane]+'에 적용');
}
app.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(screen==='lobby'){
    if(b.dataset.lobbyMode){draftMode=b.dataset.lobbyMode;render();app.querySelector('[data-lobby-mode="'+draftMode+'"]').focus({preventScroll:true});return;}
    if(b.dataset.oath){const side=Number(b.dataset.side);draft[side]=b.dataset.oath;render();app.querySelector('[data-side="'+side+'"][data-oath="'+draft[side]+'"]').focus({preventScroll:true});return;}
    if(b.id==='browse'){showCatalog(draft[0]||'moon');return;}
    if(b.id==='begin' && draft[0] && (draftMode==='practice'||draft[1])){
      const rivals=Object.keys(decks).filter(k=>k!==draft[0]);
      choices=[draft[0],draftMode==='local'?draft[1]:enemyChoice==='random'?rivals[Math.floor(Math.random()*rivals.length)]:enemyChoice];mode=draftMode;newMatch();
    }
    return;
  }
  if(b.id==='ready'){screen='plan';render();return;}
  if(b.id==='roll' && screen==='roll'){if(Duel.resolveCombat(game)){exchange=0;scrollToArenaTop();animateExchange();}return;}
  if(b.id==='skip' || b.id==='result'){clearTimers();screen='result';render();scrollToArenaTop();return;}
  if(b.id==='replay'){exchange=0;scrollToArenaTop();animateExchange();return;}
  if(b.id==='rematch'){newMatch();return;}
  if(b.id==='next'){Duel.nextTurn(game);enterPhase();return;}
  if(screen!=='plan')return;
  if(b.id==='lock'){Duel.finishPreparation(game);enterPhase();return;}
  notice='';
  if(b.id==='land')place(-1);
  if(b.id==='cancel')selected=null;
  if(b.hasAttribute('data-hand')){const i=Number(b.dataset.hand);selected=selected===i?null:i;}
  if(b.hasAttribute('data-lane')){
    const i=Number(b.dataset.lane);
    if(selected!==null)place(i);
    else if(!Duel.toggleAttack(game,i))notice=game.phase==='attack'&&game.players[game.attacker].field[i]?.id==='nike'?'니케는 출격하거나 반격하지 않습니다. 같은 열의 공격을 막고 양옆 아군을 보호합니다.':Duel.storyResumes(game,i)?'이야기가 이어지는 열입니다. 양쪽 준비가 끝나면 자동으로 교전합니다.':game.phase==='defend'?'같은 열의 아군이 자동으로 방어하고 반격합니다.':'공격할 아군 유닛을 누르세요.';
  }
  render();
  if(b.hasAttribute('data-hand')&&selected!==null&&window.innerWidth<=700){
    const c=cards[game.players[Duel.actor(game)].hand[selected]];
    app.querySelector(c.type==='지형'||!Duel.validTargets(game,selected).length?'.console':'.army.own').scrollIntoView({block:'start'});
  }
});
lobby();
