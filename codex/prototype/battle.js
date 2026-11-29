'use strict';

// All actions and combat resolution are independent of the screen and input device.
const Duel = (() => {
  const lanes = [0, 1, 2];
  const cards = {
    forge:     {name:'검은 용광로', faction:'금속', type:'지형', cost:0, text:'금속을 개방하고 소울 생산량을 1 늘린다.'},
    cloister:  {name:'백야 회랑', faction:'빛', type:'지형', cost:0, text:'빛을 개방하고 소울 생산량을 1 늘린다.'},
    rivet:     {name:'리벳 창병', faction:'금속', type:'유닛', cost:1, atk:1, def:0, hp:3, link:2, text:'인접한 금속 아군이 있으면 공격 +2.'},
    relay:     {name:'계전 보초', faction:'금속', type:'유닛', cost:2, atk:2, def:1, hp:3, text:'다른 금속 유닛이 인접 칸에 소환될 때 그 유닛의 체력 +1.'},
    press:     {name:'압연 거인', faction:'금속', type:'유닛', cost:3, atk:2, def:1, hp:4, link:2, coin:2, text:'금속 인접 시 공격 +2. 교전 코인 앞면이면 공격 +2.'},
    lancer:    {name:'초승 창수', faction:'빛', type:'유닛', cost:1, atk:2, def:0, hp:3, text:'소울 1로 낼 수 있는 공격수.'},
    knight:    {name:'서광 기사', faction:'빛', type:'유닛', cost:2, atk:3, def:1, hp:3, text:'공격 3, 방어 1로 단독 교전에 강하다.'},
    sentinel:  {name:'유리 성가대', faction:'빛', type:'유닛', cost:3, atk:4, def:1, hp:5, text:'방어자로 교전하면 이번 전투에서 방어 +1.'},
    gear:      {name:'편심 톱니', faction:'금속', type:'장비', cost:1, text:'장착한 유닛의 공격 +1. 금속 아군이 인접하면 추가 +1.'},
    mantle:    {name:'박명의 망토', faction:'빛', type:'장비', cost:1, text:'장착한 유닛의 방어 +1, 체력 +2.'},
    overload:  {name:'과부하', faction:'금속', type:'전술', cost:1, text:'지정한 아군의 공격 +2. 이번 교전에서 코인은 항상 앞면.'},
    prism:     {name:'굴절막', faction:'빛', type:'전술', cost:1, text:'지정한 아군이 이번 교전에서 받을 피해를 3 줄인다.'}
  };
  const decks = {
    mixed:{name:'금속 + 빛', home:'forge', open:['cloister','rivet','knight'], counts:{forge:3,cloister:3,rivet:4,relay:2,press:2,knight:3,lancer:1,gear:2,overload:2,prism:2}},
    metal:{name:'금속', home:'forge', open:['forge','rivet','relay'], counts:{forge:6,rivet:5,relay:4,press:3,gear:3,overload:3}},
    light:{name:'빛', home:'cloister', open:['cloister','lancer','knight'], counts:{cloister:6,lancer:5,knight:4,sentinel:3,mantle:3,prism:3}}
  };
  function makePlayer(deckId, random) {
    const recipe = decks[deckId];
    const pile = Object.entries(recipe.counts).flatMap(([id,n]) => Array(n).fill(id));
    const hand = [...recipe.open];
    hand.forEach(id => pile.splice(pile.indexOf(id),1));
    for (let i=pile.length-1; i>0; i--) {
      const j = Math.floor(random()*(i+1));
      [pile[i],pile[j]] = [pile[j],pile[i]];
    }
    hand.push(pile.pop(),pile.pop());
    return {deckId, pile, hand, lands:[recipe.home], soul:1, placed:false, field:[null,null,null], tactic:null};
  }
  function newGame(a,b,random=Math.random) {
    return {players:[makePlayer(a,random),makePlayer(b,random)], round:1, attacker:0,
      phase:'attack', attacking:[false,false,false], log:[], winner:null};
  }
  const actor = g => g.phase==='attack' ? g.attacker : 1-g.attacker;
  function adjacent(field,lane,id) {
    return lanes.filter(i=>Math.abs(i-lane)===1 && field[i] &&
      (id ? field[i].id===id : cards[field[i].id].faction==='금속'));
  }
  function canStrike(g,p,lane) {
    const u=g.players[p].field[lane];
    return !!u && u.rest!==g.round;
  }
  function stats(g,p,lane) {
    const field=g.players[p].field, u=field[lane];
    const c=cards[u.id], linked=adjacent(field,lane).length>0;
    const atk=c.atk+(linked?(c.link||0):0)+(u.gear==='gear'?(linked?2:1):0);
    return {atk,def:c.def+(u.gear==='mantle'?1:0),hp:u.hp,coin:c.coin||0};
  }
  function issue(g,index) {
    if (!['attack','defend'].includes(g.phase)) return '준비 단계가 끝났습니다.';
    const p=g.players[actor(g)], c=cards[p.hand[index]];
    if (!c) return '손에 없는 카드입니다.';
    if (c.type==='지형') return p.placed?'이번 턴에는 이미 지형을 설치했습니다.':'';
    if (!p.lands.some(id=>cards[id].faction===c.faction)) return c.faction+' 지형이 필요합니다.';
    if (p.soul<c.cost) return '소울이 부족합니다.';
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
      return canStrike(g,actor(g),i) && (g.phase==='attack'||g.attacking[i]);
    });
  }
  function play(g,index,lane) {
    if (!validTargets(g,index).includes(lane)) return false;
    const p=g.players[actor(g)], id=p.hand.splice(index,1)[0], c=cards[id];
    p.soul-=c.cost;
    if (c.type==='지형') {
      p.lands.push(id); p.soul++; p.placed=true;
    } else if (c.type==='유닛') {
      const bonus=c.faction==='금속'?adjacent(p.field,lane,'relay').length:0;
      p.field[lane]={id,hp:c.hp+bonus,gear:null,rest:0};
    } else if (c.type==='장비') {
      p.field[lane].gear=id;
      if (id==='mantle') p.field[lane].hp+=2;
    }
    else p.tactic={id,lane};
    return true;
  }
  function toggleAttack(g,lane) {
    if (g.phase!=='attack'||!lanes.includes(lane)||!canStrike(g,g.attacker,lane)) return false;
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
  function finishPreparation(g, random=Math.random) {
    if (g.phase==='attack') {g.phase='defend'; return true;}
    if (g.phase!=='defend') return false;
    const a=g.attacker,b=1-a, logs=[], wounds=[];
    const power=(side,lane,guarding)=>{
      const p=g.players[side], u=p.field[lane], s=stats(g,side,lane);
      const t=p.tactic?.lane===lane?p.tactic.id:null;
      let coin='';
      if (s.coin) {
        const heads=t==='overload'||random()<0.5;
        if (heads) s.atk+=s.coin;
        coin=heads?'코인 앞면 +'+s.coin:'코인 뒷면 +0';
      }
      if (t==='overload') s.atk+=2;
      if (guarding && u.id==='sentinel') s.def++;
      if (t==='prism') s.def+=3;
      return {...s,note:[t?cards[t].name:'',coin].filter(Boolean).join(' · ')};
    };
    lanes.forEach(lane=>{
      if (!g.attacking[lane]) return;
      const striker=g.players[a].field[lane], foe=g.players[b].field[lane];
      const attack=power(a,lane,false), trace=[cards[striker.id].name,attack.note].filter(Boolean);
      striker.rest=g.round+1;
      if (!foe || !canStrike(g,b,lane)) {
        const pile=g.players[b].pile, lost=Math.min(pile.length,attack.atk);
        pile.splice(pile.length-lost,lost);
        logs.push({lane,title:'직격 · 방어자 덱 −'+lost,detail:trace.join(' · ')});
        return;
      }
      const defend=power(b,lane,true);
      const damage=Math.max(0,attack.atk-defend.def), counter=Math.max(0,defend.atk-attack.def);
      wounds.push({unit:foe,damage},{unit:striker,damage:counter});
      const struck=(unit,amount)=>cards[unit.id].name+' −'+amount+(unit.hp<=amount?' (퇴장)':'');
      logs.push({lane,title:'방어 '+struck(foe,damage)+' / 공격 '+struck(striker,counter),
        detail:[attack.note,defend.note].filter(Boolean).join(' · ')||'공격과 반격 동시 적용'});
    });
    wounds.forEach(w=>{w.unit.hp-=w.damage;});
    for (const p of g.players) {
      lanes.forEach(i=>{if (p.field[i]?.hp<=0) p.field[i]=null;});
      p.tactic=null;
    }
    g.log=logs.length?logs:[{lane:null,title:'양쪽 모두 전열을 유지했습니다.',detail:'이번 턴에 선언한 공격이 없습니다.'}];
    g.phase='result';endIfEmpty(g);return true;
  }
  function nextTurn(g) {
    if (g.phase!=='result') return false;
    g.round++; g.attacker=1-g.attacker;g.attacking=lanes.map(()=>false);
    for (const p of g.players) {
      p.hand.push(p.pile.pop());p.placed=false;p.soul=p.lands.length;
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
          value=12+c.cost+(attacking?(!foe.field[lane]?3:0):(threatened?9:0));
          if(c.faction==='금속') value+=adjacent(p.field,lane).length*2;
        } else {
          if (!canStrike(g,us,lane)) return;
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
      if(!enemy||!canStrike(g,1-us,lane)||stats(g,us,lane).atk>stats(g,1-us,lane).def||
        unit.hp>stats(g,1-us,lane).atk)toggleAttack(g,lane);
    });
    finishPreparation(g,random);
  }
  return {cards,decks,lanes,newGame,actor,stats,canStrike,issue,validTargets,play,toggleAttack,finishPreparation,nextTurn,practiceTurn};
})();
if (typeof module!=='undefined' && module.exports) module.exports=Duel;
