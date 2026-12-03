'use strict';
const app=document.getElementById('game');
const settings=document.getElementById('settings');
const help=document.getElementById('help');
const {cards,decks,lanes}=Duel;
const factions={
  '월':{key:'moon',mark:'月'}, '화':{key:'fire',mark:'火'}, '수':{key:'water',mark:'水'}
};
const laneNames=['좌익','중앙','우익'];
const artById=Object.fromEntries(Object.keys(cards).map(id=>[id,'art/'+id+'.webp?v=10']));
let mode='practice', choices=[], game, screen, selected=null, notice='';
let exchange=0, moment='ready', timers=[];
const pname=p=>mode==='practice'?(p===0?'나':'연습 상대'):(p+1)+'P';
const deckFaction=p=>cards[decks[game.players[p].deckId].home].faction;
const factionKey=id=>factions[cards[id].faction].key;
const die=Tetra.die;
const sound=key=>window.DuelSound?.play(key);
let playback=null;
function audioSwitch(){const muted=window.DuelSound?.muted()??true,b=document.getElementById('sound');
  b.textContent=muted?'소리 꺼짐':'소리 켜짐';b.setAttribute('aria-pressed',String(!muted));}
document.addEventListener('pointerdown',()=>window.DuelSound?.unlock(),{capture:true});
document.addEventListener('keydown',()=>window.DuelSound?.unlock(),{capture:true});
document.getElementById('sound').onclick=()=>{window.DuelSound?.toggle();window.DuelSound?.unlock();audioSwitch();};
audioSwitch();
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
  catalog.innerHTML='<div class="catalog-top"><div><span class="kicker">LE MASTERS · 첫 세트</span><h2 id="catalog-title">세력 카드 도감</h2></div><button data-exit>닫기</button></div><div class="catalog-tabs">'+Object.entries(decks).map(([k,x])=>'<button data-book="'+k+'" aria-pressed="'+(k===catalogKey)+'">'+factions[x.name].mark+' '+x.name+'</button>').join('')+'</div><p class="catalog-info">'+d.region+' · '+d.style+' · '+Object.keys(d.counts).length+'종 '+Object.values(d.counts).reduce((sum,n)=>sum+n,0)+'장 · <a href="illustrations/?view=new">신규 유닛 5종 보기</a> · <a href="illustrations/?view=revised">구도를 고친 원화 보기</a> · <a href="illustrations/folio/">원화 모아보기</a></p>'+
  cardTypes.map(type=>{const group=Object.entries(d.counts).filter(([id])=>cards[id].type===type).sort(([a],[b])=>cards[a].cost-cards[b].cost);return '<section class="book-section"><h3>'+type+' <small>'+group.reduce((t,x)=>t+x[1],0)+'장</small></h3><div class="book-grid">'+group.map(([id,n])=>{const c=cards[id];return '<button class="book-card '+catalogKey+'" data-zoom="'+id+'" aria-label="'+c.name+' 크게 보기">'+plate(id)+'<span><small>비용 '+c.cost+' · '+n+'장</small><strong>'+c.name+'</strong>'+(type==='유닛'?'<i>공 '+c.atk+' · 방 '+c.def+' · 체 '+c.hp+'</i>':'')+'<span>'+c.text+'</span></span></button>';}).join('')+'</div></section>';}).join('');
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
    '<div class="turn"><small>TURN · '+(game.round%2?'전반':'후반')+'</small><b>'+String(Duel.turnNumber(game)).padStart(2,'0')+'</b></div></div>';
}
function slot(p,lane,own,targets){
  const anim=screen==='combat', model=anim?playback:game, player=model.players[p], u=player.field[lane];
  const ev=anim?game.events[exchange]:null, active=ev?.lane===lane, atk=p===game.attacker;
  const called=atk&&!!u&&(anim?model.attacking[lane]:Duel.canStrike(game,p,lane));
  const impact=active&&((moment==='strike'&&!atk)||(moment==='counter'&&atk));
  const broken=active&&((moment==='breakGuard'&&!atk)||(moment==='breakStrike'&&atk));
  const step=active&&((moment==='strike'&&atk)||(moment==='counter'&&!atk));
  const damage=atk?ev?.counter:ev?.damage;
  const tag=own&&!anim?'button':'div', target=targets.includes(lane);
  const cls=['slot',u?factionKey(u.id):'empty',called?'attack':'',target?'target':'',active?'engaged':'',step?'from-'+(own?'bottom':'top'):'',impact?'impact':'',broken?'breaking':''].join(' ');
  let inner='<span class="lanename">'+laneNames[lane]+(Duel.storyResumes(game,lane)?' · 교전 재개':called?' · 출격':'')+'</span>';
  if(u){
    const s=Duel.stats(model,p,lane);
    if(artById[u.id]) inner+=plate(u.id);
    inner+='<strong>'+cards[u.id].name+'</strong><small class="numbers">공 '+s.atk+' · 방 '+s.def+' · 체 '+s.hp+'</small>';
    if(u.id==='nike')inner+='<small>공격·반격 없음</small>'+(lane===1?'<small>날개 · 좌 '+((u.spentWings&1)?'사용함':'1회')+' / 우 '+((u.spentWings&4)?'사용함':'1회')+'</small>':'');
    if(Duel.wingGuard(player.field,lane))inner+='<small>니케의 보호</small>';
    if(u.id==='scheherazade')inner+='<small>'+ (u.storySpent?'이야기 사용함':'이야기 1회')+'</small>';
    if(u.gear)inner+='<small>'+cards[u.gear].name+'</small>';
    if(own&&player.tactic?.lane===lane)inner+='<small class="flag">전술 예약</small>';
  if(impact||broken)inner+='<b class="impact-label">'+(broken?'파괴':damage?'−'+damage:'방어')+'</b>';
  }else inner+='<strong>'+(target?'여기에 소환':impact?'덱 직접 타격':'빈 전열')+'</strong>'+(impact?'<b class="impact-label">−'+damage+'</b>':'');
  return '<'+tag+' class="'+cls+'" '+(own&&!anim?'data-lane="'+lane+'"':'')+'>'+inner+'</'+tag+'>';
}
function board(p,own){
  const m=screen==='combat'?playback:game, d=m.players[p], fac=deckFaction(p), f=factions[fac];
  const targets=own&&selected!==null?Duel.validTargets(game,selected):[];
  return '<section class="army '+f.key+(own?' own':'')+'"><div class="army-bar"><span class="crest">'+f.mark+'</span>'+
    '<div class="army-name"><b>'+decks[d.deckId].name+'</b><small>'+pname(p)+' · '+(p===game.attacker?'공격':'방어')+'</small></div>'+
    '<div class="resources"><span>라이프 <b>'+d.pile.length+'</b></span><span>손패 '+d.hand.length+'</span>'+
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
  return game.phase==='attack'?'아군은 준비가 끝나면 자동으로 출격합니다. 빈 적 전열은 덱을 타격합니다.':'황금색으로 표시된 적 전열을 보고 막을 자리에 유닛을 놓으세요.';
}
function consoleView(){
  const side=Duel.actor(game),p=game.players[side];
  const c=selected===null?null:cards[p.hand[selected]];
  const swaps=lanes.flatMap(from=>Duel.nemoTargets(game,from).map(to=>'<button data-swap-from="'+from+'" data-swap-to="'+to+'">네모 ↔ '+laneNames[to]+' '+cards[p.field[to].id].name+'</button>')).join('');
  return '<aside class="console"><div class="console-inner"><h2>'+(c?c.name:'교전 주사위')+'</h2>'+
    (c?'<p class="card-detail">'+c.text+'<br>현재 비용 '+Duel.costFor(p,c)+' 소울</p>':'<div class="dice-tray idle" aria-label="주사위 예시">'+die(3)+die(1,'red')+'</div><div class="scale">3눈 대 1눈이면 이긴 쪽 공격 +2</div>')+
    '<p class="hint" role="status">'+actionHint()+'</p>'+
    (c?'<div class="modes">'+(c.type==='지형'&&Duel.validTargets(game,selected).includes(-1)?'<button id="land" class="primary">지형 설치</button>':'')+'<button id="cancel">선택 해제</button></div>':'')+
    (swaps?'<div class="maneuver">'+swaps+'</div>':'')+
    '<button class="primary wide" id="lock">배치 완료</button></div></aside>';
}
function planning(){
  const p=Duel.actor(game);
  return title('괴이 결투',mode==='practice'?'연습 대전':'한 기기 2인 대전')+
    '<div class="tablegrid"><div class="arena">'+board(1-p,false)+'<div class="seam"><span>◆</span><b>'+
    (game.phase==='attack'?'공격 준비':'방어 준비')+'</b><span>◆</span></div>'+board(p,true)+'</div>'+
    consoleView()+'</div><div class="handhead"><h2>내 손패</h2><span>'+game.players[p].hand.length+'장</span><button id="shuffle" '+(Duel.canShuffleHand(game,p)?'':'disabled')+' aria-label="손패 셔플, 라이프 1 사용">셔플 <small>라이프 −1</small></button></div>'+
    '<div class="hand">'+(game.players[p].hand.map(card).join('')||'<p>손패가 비었습니다.</p>')+'</div>';
}
function handoff(){
  const p=Duel.actor(game);
  return title('기기를 건네세요','한 기기 2인 대전')+'<section class="pass"><h2>'+pname(p)+' · '+
  (game.phase==='attack'?'공격 준비':'방어 준비')+'</h2><p>상대가 화면을 볼 수 없을 때 손패를 여세요.</p>'+
  '<button id="ready" class="primary">'+pname(p)+' 손패 열기</button></section>';
}
function combat(){
  const ev=game.events[exchange],{attack,defense}=ev,rolling=moment==='roll';
  const p=mode==='practice'?0:game.attacker;
  const aref=cards[attack.id].name,dref=defense?cards[defense.id].name:'방어 덱';
  let line='';
  if(rolling)line='양쪽이 주사위를 굴립니다.';
  else if(moment==='landed'){
    const delta=attack.face-ev.guardFace;
    line=delta===0?'같은 눈 · 양쪽 보너스 없음':delta>0?'공격 +'+delta:defense&&defense.id!=='nike'?'반격 +'+(-delta):'방어 측 우세 · 공격 보너스 없음';
  }else if(moment==='paused')line='끝나지 않은 이야기 · 피해 없이 다음 교대로 미룹니다.';
  else if(moment==='strike')line=aref+' → '+dref+' · '+(ev.damage?'피해 '+ev.damage:'방어');
  else if(moment==='counter')line=dref+' → '+aref+' · '+(ev.counter?'반격 피해 '+ev.counter:'반격 방어');
  else if(moment==='breakGuard'||moment==='breakStrike')line=(moment==='breakGuard'?dref:aref)+' 파괴';
  const tactics=rolling?'':[attack,defense].filter(x=>x?.tactic).map(x=>cards[x.tactic].name).join(' · ');
  return title('괴이 결투',pname(game.attacker)+' 자동 출격')+
    '<div class="tablegrid battle-grid"><div class="arena">'+board(1-p,false)+'<div class="seam"><span>◆</span><b>'+laneNames[ev.lane]+' 교전 · '+(exchange+1)+' / '+game.events.length+'</b><span>◆</span></div>'+board(p,true)+'</div>'+
    '<aside class="console battle-panel"><div class="console-inner"><h2>교전 주사위</h2><div class="dice-tray"><div>'+die(attack.face,'ivory',rolling)+'<small>공격</small></div><div>'+die(ev.guardFace,'red',rolling)+'<small>방어</small></div></div>'+
    '<p class="hint" role="status">'+line+(tactics?'<small class="revealed">공개 전술 · '+tactics+'</small>':'')+'</p><button id="skip">연출 건너뛰기</button></div></aside></div>';
}
function results(){
  return title(game.winner==='draw'?'무승부':pname(game.winner)+' 승리','대전 종료')+
    '<div class="summary"><div class="totals">'+game.players.map((p,i)=>'<div><small>'+pname(i)+' · '+decks[p.deckId].name+'</small><b>라이프 '+p.pile.length+'</b></div>').join('')+'</div><p class="muted">덱이 소진되어 대전이 끝났습니다.</p>'+
    '<div class="modes"><button id="choose">세력 선택으로</button><button id="rematch" class="primary">같은 덱으로 재대전</button></div></div>';
}
function render(){
  document.getElementById('setup').hidden=screen==='lobby';
  const views={lobby:pickup,plan:planning,handoff,combat,result:results};
  app.innerHTML=views[screen]();
  if(screen==='combat'&&moment==='roll')Tetra.tumble(app);
}
function scrollToArenaTop(){window.scrollTo(0,0);}
function enterPhase(){
  selected=null;notice='';
  if(mode==='practice'&&['attack','defend'].includes(game.phase)&&Duel.actor(game)===1)Duel.practiceTurn(game);
  if(game.phase==='roll'){
    playback=JSON.parse(JSON.stringify(game));
    Duel.resolveCombat(game);exchange=0;
    if(game.events.length){scrollToArenaTop();animateExchange();return;}
    if(game.phase==='result'){Duel.nextTurn(game);enterPhase();return;}
  }
  if(game.phase==='end'){screen='result';if(game.winner!=='draw')sound(mode==='practice'&&game.winner===1?'lose':'win');}
  else screen=mode==='local'?'handoff':'plan';
  scrollToArenaTop();render();
}
function leaveCombat(){
  clearTimers();playback=null;
  if(game.phase==='result')Duel.nextTurn(game);
  enterPhase();
}
function animateExchange(){
  clearTimers();screen='combat';const ev=game.events[exchange],a=game.attacker,b=1-a,l=ev.lane;
  const short=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame=(m,k)=>{moment=m;render();if(k)sound(k);};
  let when=0;
  const after=(delay,fn)=>{when+=short?Math.min(delay,175):delay;schedule(fn,when);};
  frame('roll','roll');after(530,()=>frame('landed','land'));
  if(ev.story==='paused'){after(410,()=>frame('paused'));after(700,advance);}
  else{
    after(385,()=>{if(ev.defense)playback.players[b].field[l].hp=Math.max(0,ev.defense.hp-ev.damage);
      else playback.players[b].pile.length=ev.deckAfter;
      frame('strike','hit');});
    if(ev.defense&&ev.defense.hp<=ev.damage)after(310,()=>frame('breakGuard','break'));
    else if(ev.countered){
      after(470,()=>{playback.players[a].field[l].hp=Math.max(0,ev.attack.hp-ev.counter);frame('counter','counter');});
      if(ev.attack.hp<=ev.counter)after(315,()=>frame('breakStrike','break'));
    }
    after(540,advance);
  }
  function advance(){
    for(const side of [a,b])if(playback.players[side].field[l]?.hp<=0)playback.players[side].field[l]=null;
    if(exchange+1<game.events.length){exchange++;animateExchange();}else leaveCombat();
  }
}
function place(lane){
  if(selected===null)return;
  const c=cards[game.players[Duel.actor(game)].hand[selected]];
  if(!Duel.play(game,selected,lane)){notice=Duel.issue(game,selected)||'표시된 내 전열을 선택하세요.';return;}
  sound('place');selected=null;notice=c.name+' · '+(lane===-1?'지형 설치':laneNames[lane]+'에 적용');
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
  if(b.id==='skip'&&screen==='combat'){leaveCombat();return;}
  if(b.id==='rematch'){newMatch();return;}
  if(b.id==='choose'){lobby();return;}
  if(screen!=='plan')return;
  if(b.id==='shuffle'){
    const side=Duel.actor(game);if(Duel.shuffleHand(game,side)){sound('shuffle');selected=null;if(game.phase==='end'){enterPhase();return;}
      notice='라이프 1을 쓰고 손패를 '+game.players[side].hand.length+'장으로 다시 뽑았습니다.';render();app.querySelector('.hand')?.classList.add('fresh-hand');}
    return;
  }
  if(b.hasAttribute('data-swap-from')){if(Duel.nemoSwap(game,+b.dataset.swapFrom,+b.dataset.swapTo)){sound('place');selected=null;notice='네모 선장이 아군과 자리를 바꿨습니다.';render();}return;}
  if(b.id==='lock'){Duel.finishPreparation(game);enterPhase();return;}
  notice='';
  if(b.id==='land')place(-1);
  if(b.id==='cancel')selected=null;
  if(b.hasAttribute('data-hand')){const i=Number(b.dataset.hand);selected=selected===i?null:i;}
  if(b.hasAttribute('data-lane')){
    const i=Number(b.dataset.lane);
    if(selected!==null)place(i);
    else {const u=game.players[Duel.actor(game)].field[i];notice=u?cards[u.id].name+' · '+cards[u.id].text:'빈 전열입니다. 손에서 유닛을 골라 배치하세요.';}
  }
  render();
  if(b.hasAttribute('data-hand')&&selected!==null&&window.innerWidth<=700){
    const c=cards[game.players[Duel.actor(game)].hand[selected]];
    app.querySelector(c.type==='지형'||!Duel.validTargets(game,selected).length?'.console':'.army.own').scrollIntoView({block:'start'});
  }
});
lobby();
