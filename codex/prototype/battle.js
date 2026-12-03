'use strict';

// All actions and combat resolution are independent of the screen and input device.
const Duel = (() => {
  const lanes = [0, 1, 2];
  const cards = {};
  const unit=(name,faction,cost,atk,def,hp,text,extra={})=>({name,faction,type:'유닛',cost,atk,def,hp,text,...extra});
  const other=(name,faction,type,cost,text)=>({name,faction,type,cost,text});
  Object.assign(cards,{
    crypt:other('장미 지하묘','월','지형',0,'설치 즉시 소울 +1. 다음 교대부터 소울 1 생산.'),
    moonwell:other('달그림자 우물','월','지형',0,'설치 즉시 혈흔 +1. 다음 교대부터 소울 1 생산.'),
    attendant:unit('잔을 든 시종','월',1,2,0,3,'피해를 주면 혈흔 1. 최종 3눈으로 피해를 주면 하나 더 얻는다.'),
    archivist:unit('월궁 기록관','월',2,2,1,4,'소환 시 혈흔이 2 이상이면 양옆 아군의 공격을 영구히 1 높인다. 혈흔은 유지한다.'),
    heir:unit('창백한 후계자','월',3,3,0,4,'소환 시 혈흔이 1 이상이면 체력 +1.'),
    count:unit('드라큘라','월',4,3,1,5,'소환 시 혈흔 2를 지불할 수 있으면 자동으로 공격 +2.'),
    scheherazade:unit('셰에라자드','월',5,2,1,4,'끝나지 않은 이야기 · 처음 쓰러질 교전을 한 번 미룬다. 양쪽 모두 피해 없이 멈추고 다음 교대 준비 뒤 같은 열에서 다시 굴린다. 재개 열은 이동할 수 없다.'),
    piper:unit('하멜른의 피리꾼','월',6,3,1,6,'피리의 유인 · 월 전술을 예약하면 대상 아군 맞은편 적을 빈 인접 열로 옮긴다. 피리꾼 쪽을 우선하며 거리가 같으면 왼쪽으로 간다.'),
    mourner:unit('밤을 새는 조문객','월',7,5,2,7,'반격으로 피해를 주면 혈흔을 1 더 얻는다.'),
    ring:other('석류석 반지','월','장비',1,'공격 +1. 장착할 때 체력 +1.'),
    seal:other('박쥐 인장','월','장비',1,'방어 +1. 교전 시작 시 혈흔이 2 이상이면 공격도 +1.'),
    banquet:other('자정의 만찬','월','전술',1,'이번 교전에서 공격 +1. 피해를 주면 혈흔 1을 더 얻는다.'),
    eclipse:other('월식의 잔','월','전술',1,'이번 교전에서 방어 +2. 예약할 때 혈흔이 있으면 1을 써서 공격도 +2.'),
    cloister:other('백야 회랑','화','지형',0,'설치 즉시 소울 +1. 다음 교대부터 소울 1 생산.'),
    market:other('도깨비 장터','화','지형',0,'설치한 교대에 내 전술 비용이 1 줄어든다. 다음 교대부터 소울 1 생산.'),
    lancer:unit('초승 창수','화',1,2,0,3,'소울 1로 낼 수 있는 공격수.'),
    emberpage:unit('잿불 기수','화',2,2,0,4,'최종 눈이 홀수이면 방어 +1.'),
    knight:unit('서광 기사','화',3,3,1,4,'공격 3, 방어 1로 단독 교전에 강하다.'),
    falconer:unit('매의 결투사','화',4,3,1,5,'최종 눈이 홀수이면 공격 +1.'),
    sentinel:unit('유리 성가대','화',5,4,1,6,'방어자로 교전하면 이번 교전에서 방어 +1.'),
    zarathustra:unit('차라투스트라','화',6,4,1,6,'불의 심판 · 혼자 출격해 맞은편 유닛과 싸울 때 양쪽의 최종 눈을 2로 고정한다. 다른 눈금 효과보다 우선한다.',{sourceTitle:'조로아스터'}),
    colossus:unit('재의 거신','화',7,5,1,7,'가마의 불 · 첫 출격을 마치면 충전된다. 다음 출격은 공격 +3을 받고 충전을 쓴다. 이후 두 공격을 번갈아 한다. 반격에는 적용되지 않는다.'),
    mallet:other('혹부리 방망이','화','장비',1,'최종 눈이 홀수이면 공격 +2.'),
    mantle:other('박명의 망토','화','장비',1,'장착한 유닛의 방어 +1, 체력 +2.'),
    trick:other('뒷면 내기','화','전술',1,'이번 주사위가 0·1눈이면 각각 반대쪽 3·2눈으로 바꾼다.'),
    prism:other('굴절막','화','전술',1,'지정한 아군이 이번 교전에서 받을 피해를 3 줄인다.'),
    forge:other('검은 용광로','수','지형',0,'설치 즉시 소울 +1. 다음 교대부터 소울 1 생산.'),
    wake:other('황지 객잔','수','지형',0,'설치한 교대에 아군 옆에 처음 소환한 유닛은 체력 +1. 다음 교대부터 소울 1 생산.'),
    rivet:unit('리벳 창병','수',1,1,0,3,'인접한 금속 아군이 있으면 공격 +2.',{trait:'금속',link:2}),
    ariadne:unit('아리아드네','수',2,1,1,4,'옆에 있는 수문대 아군과 주석 병정의 공격 +1.',{sourceTitle:'아리아드네의 실',trait:'수문대'}),
    tinsoldier:unit('외다리 주석 병정','수',3,2,1,4,'대열 유지 · 인접한 금속 아군이 있으면 방어 +1. 옆의 아리아드네마다 공격 +1.',{trait:'금속'}),
    breakwater:unit('방파제의 파수장','수',4,3,1,5,'옆에 아리아드네가 있으면 방어도 +1.',{trait:'수문대'}),
    nike:unit('니케','수',5,0,2,6,'승리의 뱃머리 · 공격·반격하지 않는다. 양옆에 아군이 모두 있으면 양옆의 첫 방어 피해를 각각 2 줄인다. 니케 한 장당 각 방향 1회.',{sourceTitle:'사모트라케의 니케'}),
    nemo:unit('네모 선장','수',6,3,2,6,'잠항 기동 · 자신의 준비에 다른 아군 하나와 위치를 교환할 수 있다. 네모 한 장당 한 턴에 한 번.',{trait:'수문대'}),
    talos:unit('탈로스','수',7,4,2,8,'청동 파수 · 방어 확정 시 맞은편에서 출격하지 않았다면 공격받는 빈 인접 열로 이동해 방어한다. 둘이면 왼쪽을 먼저 지킨다.',{trait:'금속'}),
    gear:other('편심 톱니','수','장비',1,'장착한 유닛의 공격 +1. 금속 아군이 인접하면 추가 +1.'),
    ribbon:other('붉은 오랏줄','수','장비',1,'공격 +1. 옆에 아군이 있으면 추가로 +1.'),
    overload:other('과부하','수','전술',1,'이번 교전에서 공격 +2. 자신의 최종 눈을 3으로 바꾼다.'),
    procession:other('야행의 방울','수','전술',1,'이번 교전에서 자신의 눈이 최소 2. 옆에 아군이 있으면 공격 +1.')
  });
  const deckSize=40,initialHandSize=5;
  function deck(name,region,style,unitIds,landIds,gearIds,tacticIds,openingGear){
    const [home]=landIds,[vanguard]=unitIds;
    const ids=[...landIds,...unitIds,...gearIds,...tacticIds],copies=[6,4,5,4,3,3,2,2,1,3,2,3,2];
    return {name,region,style,home,vanguard,open:[home,unitIds[1],openingGear],counts:Object.fromEntries(ids.map((id,i)=>[id,copies[i]]))};
  }
  const decks={
    moon:deck('월','달의 평원','혈흔과 전술',['attendant','archivist','heir','count','scheherazade','piper','mourner'],['crypt','moonwell'],['ring','seal'],['banquet','eclipse'],'ring'),
    fire:deck('화','붉은 절벽','단독 교전과 강공',['lancer','emberpage','knight','falconer','sentinel','zarathustra','colossus'],['cloister','market'],['mallet','mantle'],['trick','prism'],'trick'),
    water:deck('수','안개의 군도','방어와 인접 연계',['rivet','ariadne','tinsoldier','breakwater','nike','nemo','talos'],['forge','wake'],['gear','ribbon'],['overload','procession'],'ribbon')
  };
  function makePlayer(deckId, random) {
    const recipe = Object.hasOwn(decks,deckId)?decks[deckId]:null;
    if(!recipe)throw new RangeError('월·화·수 중 한 세력을 선택하세요.');
    const pile = Object.entries(recipe.counts).flatMap(([id,n]) => Array(n).fill(id));
    if(pile.length!==deckSize || pile.some(id=>cards[id]?.faction!==recipe.name))throw new Error('세력 덱 구성이 올바르지 않습니다.');
    pile.splice(pile.indexOf(recipe.home),1);
    const starter=recipe.vanguard;
    pile.splice(pile.indexOf(starter),1);
    const hand = [...recipe.open];
    hand.forEach(id => pile.splice(pile.indexOf(id),1));
    for (let i=pile.length-1; i>0; i--) {
      const j = Math.floor(random()*(i+1));
      [pile[i],pile[j]] = [pile[j],pile[i]];
    }
    while(hand.length<initialHandSize)hand.push(pile.pop());
    return {deckId, pile, hand, lands:[recipe.home], soul:1, placed:false, field:[null,{id:starter,hp:cards[starter].hp,gear:null},null], blood:0, tactic:null, landGift:null};
  }
  function newGame(a,b,random=Math.random) {
    const g={players:[makePlayer(a,random),makePlayer(b,random)], round:1, attacker:0,
      phase:'attack', moves:[], storyDue:[0,0,0], attacking:[false,false,false], log:[], events:[], winner:null};
    syncAttacks(g);return g;
  }
  const actor = g => g.phase==='attack' ? g.attacker : 1-g.attacker;
  function adjacent(field,lane,id) {
    return lanes.filter(i=>Math.abs(i-lane)===1 && field[i] &&
      (id ? field[i].id===id : cards[field[i].id].trait==='금속'));
  }
  function canStrike(g,p,lane) {
    const u=g.players[p].field[lane];
    return !!u&&u.hp>0&&u.id!=='nike';
  }
  function stats(g,p,lane) {
    const field=g.players[p].field, u=field[lane];
    const c=cards[u.id], linked=adjacent(field,lane).length>0;
    let atk=c.atk+(linked?(c.link||0):0)+(u.gear==='gear'?(linked?2:1):0);
    const guides=adjacent(field,lane,'ariadne').length;
    if(c.trait==='수문대'||u.id==='tinsoldier') atk+=guides;
    if(u.gear==='ribbon') atk+=lanes.some(i=>Math.abs(i-lane)===1&&field[i])?2:1;
    if(u.gear==='ring' || (u.gear==='seal' && g.players[p].blood>=2)) atk++;
    atk+=u.boost||0;
    const def=c.def+(['mantle','seal'].includes(u.gear)?1:0)+(u.id==='breakwater'&&guides?1:0)+(u.id==='tinsoldier'&&linked?1:0);
    return {atk:u.id==='nike'?0:atk,def,hp:u.hp};
  }
  function costFor(p,c){return Math.max(0,c.cost-(p.landGift==='market' && c.type==='전술'?1:0));}
  function issue(g,index) {
    if (!['attack','defend'].includes(g.phase)) return '준비 단계가 끝났습니다.';
    const p=g.players[actor(g)], c=cards[p.hand[index]];
    if (!c) return '손에 없는 카드입니다.';
    if(c.faction!==decks[p.deckId].name)return '선택한 세력의 카드만 사용할 수 있습니다.';
    if (c.type==='지형') return p.placed?'이번 교대에는 이미 지형을 설치했습니다.':'';
    if (p.soul<costFor(p,c)) return '소울이 부족합니다.';
    if (c.type==='전술' && p.tactic) return '전술은 교대마다 한 장까지 예약합니다.';
    return '';
  }
  function validTargets(g,index) {
    if (issue(g,index)) return [];
    const p=g.players[actor(g)], c=cards[p.hand[index]];
    if (c.type==='지형') return [-1];
    return lanes.filter(i=>{
      const u=p.field[i];
      if (c.type==='유닛') return !u;
      if (!u) return false;
      if (c.type==='장비') return !u.gear;
      return g.phase==='attack'||g.attacking[i];
    });
  }
  function play(g,index,lane) {
    if (!validTargets(g,index).includes(lane)) return false;
    const p=g.players[actor(g)], id=p.hand.splice(index,1)[0], c=cards[id];
    p.soul-=costFor(p,c);
    if (c.type==='지형') {
      p.lands.push(id);p.placed=true;
      if(id===decks[p.deckId].home)p.soul++;
      else if(id==='moonwell')p.blood++;
      else p.landGift=id;
    } else if (c.type==='유닛') {
      p.field[lane]={id,hp:c.hp+(id==='heir' && p.blood>0?1:0),gear:null};
      if(p.landGift==='wake' && lanes.some(i=>Math.abs(i-lane)===1 && p.field[i])){p.field[lane].hp++;p.landGift=null;}
      if(id==='archivist' && p.blood>=2)lanes.filter(i=>Math.abs(i-lane)===1 && p.field[i]).forEach(i=>p.field[i].boost=(p.field[i].boost||0)+1);
      if(id==='count' && p.blood>=2){p.blood-=2;p.field[lane].boost=2;}
    } else if (c.type==='장비') {
      p.field[lane].gear=id;
      if (id==='mantle') p.field[lane].hp+=2;
      if (id==='ring') p.field[lane].hp++;
    }
    else {
      const paid=id==='eclipse' && p.blood>0;
      if(paid)p.blood--;
      p.tactic={id,lane,paid};
      if(c.faction==='월')lure(g,actor(g),lane);
    }
    syncAttacks(g);return true;
  }
  const storyResumes=(g,lane)=>g.storyDue[lane]===g.round;
  const turnNumber=g=>Math.ceil(g.round/2);
  // Moves preserve the actual card, equipment, damage, its declarations and its reserved tactic.
  // A suspended pair stays on its original lane, even during next preparation.
  function move(g,side,from,to,reason) {
    const p=g.players[side],u=p.field[from];
    if(!u||from===to||storyResumes(g,from)||storyResumes(g,to))return false;
    [p.field[from],p.field[to]]=[p.field[to],u];
    if(p.tactic?.lane===from)p.tactic.lane=to;
    else if(p.tactic?.lane===to)p.tactic.lane=from;
    g.moves.push({id:u.id,side,from,to,reason});syncAttacks(g);return true;
  }
  function nemoTargets(g,from) {
    if(!['attack','defend'].includes(g.phase)||!lanes.includes(from)||storyResumes(g,from))return [];
    const f=g.players[actor(g)].field,n=f[from];
    if(n?.id!=='nemo'||n.nemoTurn===turnNumber(g))return [];
    return lanes.filter(to=>to!==from&&f[to]&&!storyResumes(g,to));
  }
  function nemoSwap(g,from,to){
    if(!nemoTargets(g,from).includes(to))return false;
    const side=actor(g),n=g.players[side].field[from];
    if(!move(g,side,from,to,'nemo'))return false;
    n.nemoTurn=turnNumber(g);return true;
  }
  function lure(g,side,lane){
    const pipe=g.players[side].field.findIndex(u=>u?.id==='piper'),foe=g.players[1-side].field;
    if(pipe<0||!foe[lane]||storyResumes(g,lane))return;
    const options=lanes.filter(i=>Math.abs(i-lane)===1&&!foe[i]&&!storyResumes(g,i));
    options.sort((a,b)=>Math.abs(a-pipe)-Math.abs(b-pipe)||a-b);
    if(options.length)move(g,1-side,lane,options[0],'piper');
  }
  function guardWithTalos(g){
    const side=1-g.attacker,f=g.players[side].field;
    const guards=lanes.filter(i=>f[i]?.id==='talos');
    for(const from of guards){
      if(g.attacking[from]||storyResumes(g,from))continue;
      const to=lanes.find(i=>Math.abs(i-from)===1&&g.attacking[i]&&!f[i]&&!storyResumes(g,i));
      if(to!==undefined)move(g,side,from,to,'talos');
    }
  }
  // This snapshot is read by both UIs and is refreshed on deployment, movement and phase entry.
  function syncAttacks(g){g.attacking=lanes.map(i=>canStrike(g,g.attacker,i));}
  function canShuffleHand(g,side){
    return ['attack','defend'].includes(g.phase)&&actor(g)===side&&g.players[side].pile.length>0;
  }
  function shuffleHand(g,side,random=Math.random){
    if(!canShuffleHand(g,side))return false;
    const p=g.players[side];p.pile.pop();
    if(endIfEmpty(g)){
      g.log=[{lane:null,title:'셔플 비용으로 덱이 소진됐습니다.',detail:'마지막 라이프를 지불해 대전이 끝났습니다.'}];return true;
    }
    p.pile.push(...p.hand);p.hand.length=0;
    for(let i=p.pile.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));[p.pile[i],p.pile[j]]=[p.pile[j],p.pile[i]];
    }
    while(p.hand.length<initialHandSize&&p.pile.length)p.hand.push(p.pile.pop());
    if(endIfEmpty(g))g.log=[{lane:null,title:'셔플 보충으로 덱이 소진됐습니다.',detail:'시작 손패까지 보충하는 동안 마지막 카드를 뽑았습니다.'}];
    return true;
  }
  function endIfEmpty(g) {
    const empty=g.players.map(p=>p.pile.length===0);
    if (!empty.some(Boolean)) return false;
    g.winner=empty[0]&&empty[1]?'draw':empty[0]?1:0;
    g.phase='end';
    return true;
  }
  function finishPreparation(g) {
    if(g.phase==='attack'){syncAttacks(g);g.phase='defend';return true;}
    if(g.phase!=='defend')return false;
    syncAttacks(g);guardWithTalos(g);g.phase='roll';return true;
  }
  const rollFace=random=>Math.floor(random()*4);
  function compareDice(attack,defense,guardFace){
    const delta=attack.face-(defense?defense.face:guardFace);
    attack.dieBonus=Math.max(0,delta);attack.atk+=attack.dieBonus;
    if(defense&&defense.id!=='nike'){defense.dieBonus=Math.max(0,-delta);defense.atk+=defense.dieBonus;}
  }
  function rollUnit(g,side,lane,guarding,random,judgment=false) {
    const p=g.players[side], u=p.field[lane], base=stats(g,side,lane);
    const tactic=p.tactic?.lane===lane?p.tactic.id:null;
    const raw=rollFace(random);
    let face=raw;
    if(tactic==='trick' && raw<=1)face=3-raw;
    if(tactic==='procession')face=Math.max(2,raw);
    if(tactic==='overload')face=3;
    if(judgment)face=2;
    let atk=base.atk,def=base.def;
    const charged=!guarding&&u.id==='colossus'&&!!u.charged;
    if(charged)atk+=3;
    if(tactic==='overload')atk+=2;
    if(tactic==='banquet')atk++;
    if(tactic==='procession' && lanes.some(i=>Math.abs(i-lane)===1&&p.field[i]))atk++;
    if(tactic==='prism')def+=3;
    if(tactic==='eclipse'){def+=2;if(p.tactic.paid)atk+=2;}
    if(u.id==='falconer' && face%2)atk++;
    if(u.gear==='mallet' && face%2)atk+=2;
    if(u.id==='emberpage' && face%2)def++;
    if(guarding && u.id==='sentinel')def++;
    return {id:u.id,side,hp:u.hp,baseAtk:base.atk,atk:u.id==='nike'?0:atk,def,raw,face,judgment,charged,dieBonus:0,tactic};
  }
  // The two wing positions are independent charges on this particular Nike.
  function wingGuard(field,lane){
    const nike=field[1];
    return (lane===0||lane===2)&&nike?.id==='nike'&&field[0]&&field[2]&&!(nike.spentWings&(1<<lane))?nike:null;
  }
  function resolveCombat(g,random=Math.random) {
    if(g.phase!=='roll')return false;
    const a=g.attacker,b=1-a,bloodGains=[0,0];
    g.events=[]; g.log=[];
    const collect=(roll,damage)=>{
      if(!roll || damage<=0 || cards[roll.id].faction!=='월')return;
      const gain=1+Number(roll.id==='attendant' && roll.face===3)+Number(roll.tactic==='banquet')+Number(roll.id==='mourner' && roll.side===b);
      bloodGains[roll.side]+=gain;
      roll.bloodGain=gain;
    };
    const strikes=lanes.filter(i=>(g.attacking[i]||storyResumes(g,i))&&canStrike(g,a,i));
    for(const lane of strikes){
      const resumed=storyResumes(g,lane);
      if(resumed)g.storyDue[lane]=0;
      const judgment=strikes.length===1&&g.players[a].field[lane].id==='zarathustra'&&!!g.players[b].field[lane];
      const attack=rollUnit(g,a,lane,false,random,judgment);
      const defense=g.players[b].field[lane]?rollUnit(g,b,lane,true,random,judgment):null;
      const guardFace=defense?defense.face:rollFace(random);
      compareDice(attack,defense,guardFace);
      const pile=g.players[b].pile, deckBefore=pile.length;
      const incoming=defense?Math.max(0,attack.atk-defense.def):Math.min(pile.length,attack.atk);
      const wing=defense&&incoming>0?wingGuard(g.players[b].field,lane):null;
      const protection=wing?Math.min(2,incoming):0,damage=incoming-protection;
      const countered=!!defense&&defense.id!=='nike'&&defense.hp>damage&&attack.hp>0;
      const counter=countered?Math.max(0,defense.atk-attack.def):0;
      if(defense&&!resumed){
        const threatened=[[g.players[a].field[lane],counter],[g.players[b].field[lane],damage]]
          .filter(([u,n])=>u.id==='scheherazade'&&!u.storySpent&&n>=u.hp);
        if(threatened.length){
          for(const [u] of threatened)u.storySpent=true;
          g.storyDue[lane]=g.round+1;
          g.events.push({lane,attack,defense,guardFace,damage:0,counter:0,countered:false,deckBefore,deckAfter:deckBefore,story:'paused'});
          g.log.push({lane,title:'셰에라자드 · 끝나지 않은 이야기',detail:'양쪽 모두 피해 없이 멈췄습니다. 다음 교대 준비 뒤 같은 열에서 다시 굴립니다.'});
          continue;
        }
      }
      if(attack.id==='colossus')g.players[a].field[lane].charged=!attack.charged;
      if(wing)wing.spentWings=(wing.spentWings||0)|(1<<lane);
      if(defense){
        const guard=g.players[b].field[lane],striker=g.players[a].field[lane];
        guard.hp-=damage;if(guard.hp<=0)g.players[b].field[lane]=null;
        if(countered){striker.hp-=counter;if(striker.hp<=0)g.players[a].field[lane]=null;}
      }else pile.splice(pile.length-damage,damage);
      collect(attack,damage);collect(defense,counter);
      const title=defense?cards[attack.id].name+' −'+counter+' / '+cards[defense.id].name+' −'+damage:'직격 · 방어 덱 −'+damage;
      g.events.push({lane,attack,defense,guardFace,damage,counter,countered,deckBefore,deckAfter:pile.length,protection,story:resumed?'resumed':null});
      g.log.push({lane,title,detail:(resumed?'이야기 재개 · ':'')+(judgment?'불의 심판 · ':'')+(protection?'니케가 피해 '+protection+' 방어 · ':'')+'공격 '+attack.face+'눈'+(defense?(countered?' · 반격 '+defense.face+'눈':defense.id==='nike'?' · 니케는 반격하지 않음':' · 격파되어 반격 없음'):' · 방어 덱 '+guardFace+'눈')});
    }
    g.players.forEach((p,i)=>p.blood+=bloodGains[i]);

    for(const p of g.players){
      lanes.forEach(i=>{if(p.field[i]?.hp<=0)p.field[i]=null;});
      p.tactic=null;
    }
    if(!g.log.length)g.log.push({lane:null,title:'출격할 유닛이 없습니다.',detail:'공격 가능한 유닛이 없어 교전을 건너뜁니다.'});
    g.phase='result';endIfEmpty(g);return true;
  }
  function nextTurn(g) {
    if (g.phase!=='result') return false;
    g.events=[];g.moves=[];g.round++; g.attacker=1-g.attacker;syncAttacks(g);
    for (const p of g.players) {
      p.hand.push(p.pile.pop());p.placed=false;p.landGift=null;p.soul=p.lands.length;
    }
    g.phase='attack';
    if(endIfEmpty(g)) g.log=[{lane:null,title:'카드 보충으로 덱이 소진됐습니다.',detail:'양쪽이 이번 턴의 카드를 동시에 뽑았습니다.'}];
    return true;
  }
  // The practice opponent considers its own hand and both public fields.
  function practiceTurn(g,random=Math.random) {
    const us=actor(g), p=g.players[us], foe=g.players[1-us], attacking=g.phase==='attack';
    // With a thin hand and a safe life total the opponent can take the same redraw as a human.
    if(p.hand.length<=2&&p.pile.length>=14&&p.field.some(u=>!u)&&!p.hand.some((id,i)=>cards[id].type==='유닛'&&validTargets(g,i).length))
      shuffleHand(g,us,random);
    while (true) {
      let best=null;
      p.hand.forEach((id,index)=>validTargets(g,index).forEach(lane=>{
        const c=cards[id], threatened=lane>=0&&g.attacking[lane];
        let value;
        if (c.type==='지형') value=100+(p.lands.includes(id)?0:3);
        else if (c.type==='유닛') {
          if(id==='nike'&&lane!==1&&attacking&&p.field[1]?.id==='nike')return;
          value=12+c.cost+(attacking?(!foe.field[lane]?3:0):(threatened?9:0));
          if(id==='nike')value+=lane===1?7:(threatened?0:-10);
          if(c.trait==='금속') value+=adjacent(p.field,lane).length*2;
          if(c.trait==='수문대' && lanes.some(i=>Math.abs(i-lane)===1&&p.field[i])) value+=3;
        } else {
          value=(c.type==='장비'?6:3)+(threatened?3:0);
        }
        value+=random()*0.7;
        if(!best||value>best.value)best={index,lane,value};
      }));
      if(!best)break;
      play(g,best.index,best.lane);
    }
    for(const from of lanes){
      const targets=nemoTargets(g,from);
      // On defense, move the captain into danger to screen a fragile ally.
      if(!attacking&&!g.attacking[from]){
        const to=targets.find(i=>g.attacking[i]&&p.field[i].hp<p.field[from].hp);
        if(to!==undefined)nemoSwap(g,from,to);
      }
    }
    finishPreparation(g,random);
  }
  return {cards,decks,deckSize,initialHandSize,lanes,turnNumber,canShuffleHand,shuffleHand,nemoTargets,nemoSwap,storyResumes,wingGuard,costFor,newGame,actor,stats,canStrike,issue,validTargets,play,finishPreparation,resolveCombat,nextTurn,practiceTurn};
})();
if (typeof module!=='undefined' && module.exports) module.exports=Duel;
