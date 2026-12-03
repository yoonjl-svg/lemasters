'use strict';

// All actions and combat resolution are independent of the screen and input device.
const Duel = (() => {
  const lanes = [0, 1, 2];
  const cards = {
    forge:     {name:'검은 용광로', faction:'수', type:'지형', cost:0, text:'설치 즉시 소울 +1. 매 턴 소울을 1 생산한다.'},
    cloister:  {name:'백야 회랑', faction:'화', type:'지형', cost:0, text:'설치 즉시 소울 +1. 매 턴 소울을 1 생산한다.'},
    rivet:     {name:'리벳 창병', faction:'수', trait:'금속', type:'유닛', cost:1, atk:1, def:0, hp:3, link:2, text:'인접한 금속 아군이 있으면 공격 +2.'},
    relay:     {name:'계전 보초', faction:'수', trait:'금속', type:'유닛', cost:2, atk:2, def:2, hp:3, text:'다른 금속 유닛이 인접 칸에 소환될 때 그 유닛의 체력 +1.'},
    press:     {name:'압연 거인', faction:'수', trait:'금속', type:'유닛', cost:3, atk:2, def:1, hp:4, link:2, coin:2, text:'금속 인접 시 공격 +2. 4~6눈이면 추가 공격 +2.'},
    lancer:    {name:'초승 창수', faction:'화', type:'유닛', cost:1, atk:2, def:0, hp:3, text:'소울 1로 낼 수 있는 공격수.'},
    knight:    {name:'서광 기사', faction:'화', type:'유닛', cost:2, atk:3, def:1, hp:3, text:'공격 3, 방어 1로 단독 교전에 강하다.'},
    sentinel:  {name:'유리 성가대', faction:'화', type:'유닛', cost:3, atk:4, def:1, hp:5, text:'방어자로 교전하면 이번 전투에서 방어 +1.'},
    gear:      {name:'편심 톱니', faction:'수', type:'장비', cost:1, text:'장착한 유닛의 공격 +1. 금속 아군이 인접하면 추가 +1.'},
    mantle:    {name:'박명의 망토', faction:'화', type:'장비', cost:1, text:'장착한 유닛의 방어 +1, 체력 +2.'},
    overload:  {name:'과부하', faction:'수', type:'전술', cost:1, text:'지정한 아군의 공격 +2. 이번 교전은 항상 6눈으로 판정.'},
    prism:     {name:'굴절막', faction:'화', type:'전술', cost:1, text:'지정한 아군이 이번 교전에서 받을 피해를 3 줄인다.'}
  };
  Object.assign(cards, {
    wake: {name:'황지 객잔',faction:'수',type:'지형',cost:0,text:'설치한 턴에 아군 옆에 처음 소환한 유닛은 체력 +1. 다음 턴부터 소울 1 생산.'},
    nike: {name:'니케',sourceTitle:'사모트라케의 니케',faction:'수',type:'유닛',cost:3,atk:0,def:1,hp:5,text:'승리의 뱃머리 · 공격과 반격을 하지 않는다. 양옆에 아군이 모두 있으면 양옆의 첫 방어 피해를 각각 2 줄인다. 니케 한 장당 각 방향 1회.'},
    chanter: {name:'방울잡이',faction:'수', trait:'수문대',type:'유닛',cost:2,atk:1,def:1,hp:4,text:'옆에 있는 다른 수문대 유닛의 공격 +1.'},
    breakwater: {name:'방파제의 파수장',faction:'수', trait:'수문대',type:'유닛',cost:3,atk:3,def:1,hp:5,text:'옆에 방울잡이가 있으면 방어도 +1.'},
    ribbon: {name:'붉은 오랏줄',faction:'수',type:'장비',cost:1,text:'공격 +1. 옆에 아군이 있으면 추가로 +1.'},
    procession: {name:'야행의 방울',faction:'수',type:'전술',cost:1,text:'이번 교전에서 주사위가 최소 4눈. 옆에 아군이 있으면 공격 +1.'},
    market: {name:'도깨비 장터',faction:'화',type:'지형',cost:0,text:'설치한 턴에 내 전술 비용이 1 줄어든다. 다음 턴부터 소울 1 생산.'},
    emberpage: {name:'잿불 기수',faction:'화',type:'유닛',cost:1,atk:2,def:0,hp:4,text:'홀수 눈이면 방어 +1.'},
    zarathustra: {name:'차라투스트라',sourceTitle:'조로아스터',faction:'화',type:'유닛',cost:3,atk:3,def:1,hp:5,text:'불의 심판 · 혼자 출격해 맞은편 유닛과 싸울 때 양쪽의 최종 주사위 눈을 4로 고정한다. 다른 눈금 효과보다 우선한다.'},
    falconer: {name:'매의 결투사',faction:'화',type:'유닛',cost:2,atk:2,def:1,hp:4,text:'홀수 눈이면 공격 +1.'},
    mallet: {name:'혹부리 방망이',faction:'화',type:'장비',cost:1,text:'홀수 눈에 공격 +2.'},
    trick: {name:'뒷면 내기',faction:'화',type:'전술',cost:1,text:'이번 주사위가 1~3이면 뒤집어 6~4눈으로 판정.'},
    crypt: {name:'장미 지하묘',faction:'월',type:'지형',cost:0,text:'설치 즉시 소울 +1. 매 턴 소울을 1 생산한다.'},
    attendant: {name:'잔을 든 시종',faction:'월',type:'유닛',cost:1,atk:2,def:0,hp:3,text:'피해를 주면 혈흔 1. 5·6눈이면 하나 더 얻는다.'},
    scheherazade: {name:'셰에라자드',faction:'월',type:'유닛',cost:1,atk:1,def:0,hp:3,text:'끝나지 않은 이야기 · 처음 쓰러질 교전을 한 번 미룬다. 양쪽 모두 피해 없이 멈추고, 다음 턴 준비 뒤 같은 열에서 다시 굴린다.'},
    heir: {name:'창백한 후계자',faction:'월',type:'유닛',cost:2,atk:3,def:0,hp:4,text:'소환 시 혈흔이 1 이상이면 체력 +1.'},
    count: {name:'드라큘라',faction:'월',type:'유닛',cost:3,atk:3,def:1,hp:5,text:'소환 시 혈흔 2를 지불할 수 있으면 자동으로 공격 +2.'},
    ring: {name:'석류석 반지',faction:'월',type:'장비',cost:1,text:'공격 +1. 장착할 때 체력 +1.'},
    banquet: {name:'자정의 만찬',faction:'월',type:'전술',cost:1,text:'이번 교전에서 공격 +1. 피해를 주면 혈흔 1을 더 얻는다.'}
  });
  Object.assign(cards, {
    moonwell: {name:'달그림자 우물',faction:'월',type:'지형',cost:0,text:'설치 즉시 혈흔 +1. 다음 턴부터 소울 1 생산.'},
    mourner: {name:'밤을 새는 조문객',faction:'월',type:'유닛',cost:2,atk:2,def:1,hp:4,text:'반격으로 피해를 주면 혈흔을 1 더 얻는다.'},
    archivist: {name:'월궁 기록관',faction:'월',type:'유닛',cost:3,atk:2,def:1,hp:4,text:'소환 시 혈흔이 2 이상이면 양옆 아군의 공격을 영구히 1 높인다. 혈흔은 유지한다.'},
    seal: {name:'박쥐 인장',faction:'월',type:'장비',cost:1,text:'방어 +1. 교전 시작 시 혈흔이 2 이상이면 공격도 +1.'},
    eclipse: {name:'월식의 잔',faction:'월',type:'전술',cost:1,text:'이번 교전에서 방어 +2. 예약할 때 혈흔이 있으면 1을 써서 공격도 +2.'}
  });
  const deckSize=40;
  const decks = {
    moon: {
      name:'월', region:'달의 평원', style:'혈흔 축적', home:'crypt', vanguard:'attendant', open:['crypt','heir','ring'],
      counts:{crypt:6,moonwell:4,attendant:5,scheherazade:4,heir:4,mourner:3,archivist:2,count:2,ring:3,seal:2,banquet:3,eclipse:2}
    },
    fire: {
      name:'화', region:'붉은 절벽', style:'눈금 조작과 공세', home:'cloister', vanguard:'lancer', open:['cloister','knight','trick'],
      counts:{cloister:6,market:4,lancer:5,emberpage:4,knight:4,falconer:3,zarathustra:2,sentinel:2,mallet:3,mantle:2,trick:3,prism:2}
    },
    water: {
      name:'수', region:'안개의 군도', style:'인접 유닛 연계', home:'forge', vanguard:'rivet', open:['forge','relay','ribbon'],
      counts:{forge:6,wake:4,rivet:6,relay:4,chanter:4,nike:2,breakwater:2,press:2,gear:3,ribbon:2,overload:3,procession:2}
    }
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
    hand.push(pile.pop(),pile.pop());
    return {deckId, pile, hand, lands:[recipe.home], soul:1, placed:false, field:[null,{id:starter,hp:cards[starter].hp,gear:null},null], blood:0, tactic:null, landGift:null};
  }
  function newGame(a,b,random=Math.random) {
    return {players:[makePlayer(a,random),makePlayer(b,random)], round:1, attacker:0,
      phase:'attack', storyDue:[0,0,0], attacking:[false,false,false], log:[], events:[], winner:null};
  }
  const actor = g => g.phase==='attack' ? g.attacker : 1-g.attacker;
  function adjacent(field,lane,id) {
    return lanes.filter(i=>Math.abs(i-lane)===1 && field[i] &&
      (id ? field[i].id===id : cards[field[i].id].trait==='금속'));
  }
  function canStrike(g,p,lane) {
    const u=g.players[p].field[lane];
    return !!u&&u.id!=='nike';
  }
  function stats(g,p,lane) {
    const field=g.players[p].field, u=field[lane];
    const c=cards[u.id], linked=adjacent(field,lane).length>0;
    let atk=c.atk+(linked?(c.link||0):0)+(u.gear==='gear'?(linked?2:1):0);
    const bells=adjacent(field,lane,'chanter').length;
    if(c.trait==='수문대') atk+=bells;
    if(u.gear==='ribbon') atk+=lanes.some(i=>Math.abs(i-lane)===1&&field[i])?2:1;
    if(u.gear==='ring' || (u.gear==='seal' && g.players[p].blood>=2)) atk++;
    atk+=u.boost||0;
    const def=c.def+(['mantle','seal'].includes(u.gear)?1:0)+(u.id==='breakwater'&&bells?1:0);
    return {atk:u.id==='nike'?0:atk,def,hp:u.hp};
  }
  function costFor(p,c){return Math.max(0,c.cost-(p.landGift==='market' && c.type==='전술'?1:0));}
  function issue(g,index) {
    if (!['attack','defend'].includes(g.phase)) return '준비 단계가 끝났습니다.';
    const p=g.players[actor(g)], c=cards[p.hand[index]];
    if (!c) return '손에 없는 카드입니다.';
    if(c.faction!==decks[p.deckId].name)return '선택한 세력의 카드만 사용할 수 있습니다.';
    if (c.type==='지형') return p.placed?'이번 턴에는 이미 지형을 설치했습니다.':'';
    if (p.soul<costFor(p,c)) return '소울이 부족합니다.';
    if (c.type==='전술' && p.tactic) return '전술은 턴마다 한 장까지 예약합니다.';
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
      const bonus=c.trait==='금속'?adjacent(p.field,lane,'relay').length:0;
      p.field[lane]={id,hp:c.hp+bonus+(id==='heir' && p.blood>0?1:0),gear:null};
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
    }
    return true;
  }
  const storyResumes=(g,lane)=>g.storyDue[lane]===g.round;
  function toggleAttack(g,lane) {
    if (g.phase!=='attack'||!lanes.includes(lane)||storyResumes(g,lane)||!canStrike(g,g.attacker,lane)) return false;
    g.attacking[lane]=!g.attacking[lane];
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
    if(g.phase==='attack'){g.phase='defend';return true;}
    if(g.phase!=='defend')return false;
    g.phase='roll';return true;
  }
  function rollUnit(g,side,lane,guarding,random,judgment=false) {
    const p=g.players[side], u=p.field[lane], base=stats(g,side,lane);
    const tactic=p.tactic?.lane===lane?p.tactic.id:null;
    const raw=1+Math.floor(random()*6);
    let face=raw;
    if(tactic==='trick' && raw<4)face=7-raw;
    if(tactic==='procession')face=Math.max(4,raw);
    if(tactic==='overload')face=6;
    if(judgment)face=4;
    const dieBonus=face===6?2:face>=4?1:0;
    let atk=base.atk+dieBonus, def=base.def;
    if(tactic==='overload')atk+=2;
    if(tactic==='banquet')atk++;
    if(tactic==='procession' && lanes.some(i=>Math.abs(i-lane)===1&&p.field[i]))atk++;
    if(tactic==='prism')def+=3;
    if(tactic==='eclipse'){def+=2;if(p.tactic.paid)atk+=2;}
    if(u.id==='press' && face>=4)atk+=2;
    if(u.id==='falconer' && face%2)atk++;
    if(u.gear==='mallet' && face%2)atk+=2;
    if(u.id==='emberpage' && face%2)def++;
    if(guarding && u.id==='sentinel')def++;
    return {id:u.id,side,hp:u.hp,baseAtk:base.atk,atk:u.id==='nike'?0:atk,def,raw,face,judgment,dieBonus:u.id==='nike'?0:dieBonus,tactic};
  }
  // The two wing positions are independent charges on this particular Nike.
  function wingGuard(field,lane){
    const nike=field[1];
    return (lane===0||lane===2)&&nike?.id==='nike'&&field[0]&&field[2]&&!(nike.spentWings&(1<<lane))?nike:null;
  }
  function resolveCombat(g,random=Math.random) {
    if(g.phase!=='roll')return false;
    const a=g.attacker,b=1-a,wounds=[],bloodGains=[0,0];
    g.events=[]; g.log=[];
    const collect=(roll,damage)=>{
      if(!roll || damage<=0 || cards[roll.id].faction!=='월')return;
      const gain=1+Number(roll.id==='attendant' && roll.face>=5)+Number(roll.tactic==='banquet')+Number(roll.id==='mourner' && roll.side===b);
      bloodGains[roll.side]+=gain;
      roll.bloodGain=gain;
    };
    const strikes=lanes.filter(i=>g.attacking[i]||storyResumes(g,i));
    for(const lane of strikes){
      const resumed=storyResumes(g,lane);
      if(resumed)g.storyDue[lane]=0;
      const judgment=strikes.length===1&&g.players[a].field[lane].id==='zarathustra'&&!!g.players[b].field[lane];
      const attack=rollUnit(g,a,lane,false,random,judgment);
      const defense=g.players[b].field[lane]?rollUnit(g,b,lane,true,random,judgment):null;
      const pile=g.players[b].pile, deckBefore=pile.length;
      const incoming=defense?Math.max(0,attack.atk-defense.def):Math.min(pile.length,attack.atk);
      const wing=defense&&incoming>0?wingGuard(g.players[b].field,lane):null;
      const protection=wing?Math.min(2,incoming):0,damage=incoming-protection;
      const counter=defense?Math.max(0,defense.atk-attack.def):0;
      if(defense&&!resumed){
        const threatened=[[g.players[a].field[lane],counter],[g.players[b].field[lane],damage]]
          .filter(([u,n])=>u.id==='scheherazade'&&!u.storySpent&&n>=u.hp);
        if(threatened.length){
          for(const [u] of threatened)u.storySpent=true;
          g.storyDue[lane]=g.round+1;
          g.events.push({lane,attack,defense,damage:0,counter:0,deckBefore,deckAfter:deckBefore,story:'paused'});
          g.log.push({lane,title:'셰에라자드 · 끝나지 않은 이야기',detail:'양쪽 모두 피해 없이 멈췄습니다. 다음 턴 준비 뒤 같은 열에서 다시 굴립니다.'});
          continue;
        }
      }
      if(wing)wing.spentWings=(wing.spentWings||0)|(1<<lane);
      if(defense){
        wounds.push([g.players[b].field[lane],damage],[g.players[a].field[lane],counter]);
      }else pile.splice(pile.length-damage,damage);
      collect(attack,damage);collect(defense,counter);
      const title=defense?cards[attack.id].name+' −'+counter+' / '+cards[defense.id].name+' −'+damage:'직격 · 방어 덱 −'+damage;
      g.events.push({lane,attack,defense,damage,counter,deckBefore,deckAfter:pile.length,protection,story:resumed?'resumed':null});
      g.log.push({lane,title,detail:(resumed?'이야기 재개 · ':'')+(judgment?'불의 심판 · ':'')+(protection?'니케가 피해 '+protection+' 방어 · ':'')+'공격 '+attack.face+'눈'+(defense?(defense.id==='nike'?' · 니케는 반격하지 않음':' · 반격 '+defense.face+'눈'):'')});
    }
    g.players.forEach((p,i)=>p.blood+=bloodGains[i]);
    wounds.forEach(([unit,amount])=>unit.hp-=amount);
    for(const p of g.players){
      lanes.forEach(i=>{if(p.field[i]?.hp<=0)p.field[i]=null;});
      p.tactic=null;
    }
    if(!g.log.length)g.log.push({lane:null,title:'양쪽 모두 전열을 유지했습니다.',detail:'이번 턴에 선언한 공격이 없습니다.'});
    g.phase='result';endIfEmpty(g);return true;
  }
  function nextTurn(g) {
    if (g.phase!=='result') return false;
    g.events=[]; g.round++; g.attacker=1-g.attacker;g.attacking=lanes.map(i=>storyResumes(g,i));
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
          value=(c.type==='장비'?6:3)+(threatened?3:0)+(p.field[lane].id==='press'?2:0);
        }
        value+=random()*0.7;
        if(!best||value>best.value)best={index,lane,value};
      }));
      if(!best)break;
      play(g,best.index,best.lane);
    }
    if(attacking) lanes.forEach(lane=>{
      if(!canStrike(g,us,lane))return;
      const enemy=foe.field[lane],unit=p.field[lane];
      if(!enemy||stats(g,us,lane).atk>stats(g,1-us,lane).def||
        unit.hp>stats(g,1-us,lane).atk)toggleAttack(g,lane);
    });
    finishPreparation(g,random);
  }
  return {cards,decks,deckSize,lanes,storyResumes,wingGuard,costFor,newGame,actor,stats,canStrike,issue,validTargets,play,toggleAttack,finishPreparation,resolveCombat,nextTurn,practiceTurn};
})();
if (typeof module!=='undefined' && module.exports) module.exports=Duel;
