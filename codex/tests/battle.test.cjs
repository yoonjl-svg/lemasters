'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),d=require('../prototype/battle.js');
const keys=['moon','fire','water'], all=Object.keys(d.cards),unit=id=>({id,hp:d.cards[id].hp,gear:null});
const game=(a='water',b='water')=>d.newGame(a,b,()=>0),l=[0,1,2];
const fight=(g,random=()=>0)=>{if(g.phase==='attack')assert(d.finishPreparation(g));if(g.phase==='defend')assert(d.finishPreparation(g));assert(d.resolveCombat(g,random));return g.events;};
const rngFor=(...faces)=>{let i=0;return ()=>{assert(i<faces.length,'unexpected roll');return (faces[i++]+0.1)/4;};};
const play=(g,id,slot)=>{const p=g.players[d.actor(g)];p.hand.unshift(id);assert(d.play(g,0,slot),id);};
const allStages=[['attendant','archivist','heir','count','scheherazade','piper','mourner'],['lancer','emberpage','knight','falconer','sentinel','zarathustra','colossus'],['rivet','ariadne','tinsoldier','breakwater','nike','nemo','talos']];
assert.deepEqual(Object.keys(d.decks),keys);assert.equal(d.initialHandSize,5);assert.equal(d.deckSize,40);assert.equal(all.length,39);assert.equal(all.filter(id=>d.cards[id].type==='유닛').length,21);
for(const [i,k] of keys.entries()){
 const deck=d.decks[k],g=game(k,k); assert.equal(Object.keys(deck.counts).length,13);assert.equal(Object.values(deck.counts).reduce((a,b)=>a+b),40);
 const units=Object.keys(deck.counts).filter(id=>d.cards[id].type==='유닛'); assert.deepEqual(units,allStages[i]);assert.deepEqual(units.map(id=>d.cards[id].cost),[1,2,3,4,5,6,7]);assert.deepEqual(units.map(id=>deck.counts[id]),[5,4,3,3,2,2,1]);
 const totals={};for(const [id,n] of Object.entries(deck.counts)){const c=d.cards[id];assert.equal(c.faction,deck.name);totals[c.type]=(totals[c.type]||0)+n;}assert.deepEqual(totals,{지형:10,유닛:20,장비:5,전술:5});
 for(const p of g.players){const actual={};for(const id of [...p.pile,...p.hand,...p.lands,p.field[1].id])actual[id]=(actual[id]||0)+1;assert.deepEqual(actual,deck.counts);assert.equal(p.pile.length,33);assert.equal(p.hand.length,d.initialHandSize);}
 for(const id of all.filter(id=>d.cards[id].faction!==deck.name)){g.players[0].hand.unshift(id);assert.match(d.issue(g,0),/선택한 세력/);assert(!d.play(g,0,-1));g.players[0].hand.shift();}
}
assert.throws(()=>d.newGame('mixed','moon'),RangeError);
// Exhaust every D4 pair against both a unit and a defenseless lane.
for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(const defended of [true,false]){
 const g=game('fire','fire');const p=g.players[1];if(defended)p.field[1].hp=10;else p.field[1]=null;
 const [e]=fight(g,rngFor(a,b));assert.deepEqual([e.attack.raw,e.attack.face,e.guardFace,e.attack.dieBonus],[a,a,b,Math.max(0,a-b)]);
 assert.equal(e.damage,2+Math.max(0,a-b));assert.equal(e.deckBefore-e.deckAfter,defended?0:e.damage);
 if(defended){assert.deepEqual([e.defense.raw,e.defense.face,e.defense.dieBonus,e.counter,e.countered],[b,b,Math.max(0,b-a),2+Math.max(0,b-a),true]);}else{assert.equal(e.defense,null);assert.equal(e.counter,0);assert(!e.countered);}
}
// Unconditional offense for both players; new units join immediately and casualties never retaliate.
{const g=game('fire','water');assert.deepEqual(g.attacking,[false,true,false]);g.players[0].soul=3;play(g,'knight',2);assert.deepEqual(g.attacking,[false,true,true]);g.players[1].field[1].hp=1;
 const [a,b]=fight(g,rngFor(0,3,0,0));assert.equal(a.defense.dieBonus,3);assert.equal(a.counter,0);assert(!a.countered);assert.equal(g.players[0].field[1].hp,3);assert.equal(b.lane,2);assert.equal(a.deckBefore,a.deckAfter);
 assert(d.nextTurn(g));assert.deepEqual(g.attacking,[false,false,false]);g.players[1].soul=9;play(g,'rivet',0);play(g,'nike',1);assert.deepEqual(g.attacking,[true,false,false]);assert.deepEqual(fight(g).map(e=>e.lane),[0]);}
{const g=game('moon','moon');const [e]=fight(g,rngFor(3,3));assert(e.countered);assert.deepEqual(g.players.map(p=>p.blood),[2,2]);assert(d.nextTurn(g));assert.equal(d.turnNumber(g),1);const [rep]=fight(g);assert.equal(rep.attack.id,'attendant');assert(!rep.countered);assert(d.nextTurn(g));assert.equal(d.turnNumber(g),2);}
{const g=game('fire','fire');g.players[0].field[1]=unit('knight');g.players[1].field=[unit('lancer'),null,null];const [e]=fight(g);assert.equal(e.defense,null);assert.equal(g.players[1].field[0].hp,3);}
for(const raw of [0,1,2,3]){
 const g=game('fire','water');g.players[0].tactic={id:'trick',lane:1};g.players[1].tactic={id:'procession',lane:1};
 const [e]=fight(g,rngFor(raw,raw));assert.equal(e.attack.face,[3,2,2,3][raw]);assert.equal(e.defense.face,Math.max(2,raw));
}
{const g=game();g.players[0].tactic={id:'overload',lane:1};const [e]=fight(g,rngFor(0,1));assert.deepEqual([e.attack.raw,e.attack.face,e.attack.dieBonus,e.attack.atk],[0,3,2,5]);}
for(const [other,enemy,expect] of [[false,true,true],[true,true,false],[false,false,false]]){
 const g=game('fire','water');g.players[0].field[1]=unit('zarathustra');g.players[1].field[1]=enemy?unit('breakwater'):null;if(other)g.players[0].field[0]=unit('lancer');
 g.players[0].tactic={id:'trick',lane:1};g.players[1].tactic={id:'overload',lane:1};const e=fight(g).find(e=>e.lane===1);
 assert.equal(e.attack.judgment,expect);assert.equal(e.attack.face,expect?2:3);if(expect){assert.equal(e.defense.face,2);assert.equal(e.attack.dieBonus+e.defense.dieBonus,0);}
}
{const g=game('fire','water');g.players[0].field[1]=unit('emberpage');g.players[0].field[1].gear='mallet';assert.deepEqual(fight(g,rngFor(1,1)).map(e=>[e.attack.def,e.attack.atk]),[[1,4]]);}
{const g=game('fire','water');g.players[0].field[1]=unit('falconer');const [e]=fight(g,rngFor(3,3));assert.equal(e.attack.atk,4);}
{const g=game('water','fire');g.players[1].field[1]=unit('sentinel');assert.equal(fight(g)[0].defense.def,2);}
// Formation and economy effects are resolved by the card actually occupying each slot.
{const g=game(),p=g.players[0];p.field=[unit('rivet'),unit('tinsoldier'),unit('ariadne')];assert.equal(d.stats(g,0,0).atk,3);assert.deepEqual(d.stats(g,0,1),{atk:3,def:2,hp:4});p.field[1].gear='gear';assert.equal(d.stats(g,0,1).atk,5);p.field[0]=null;assert.deepEqual(d.stats(g,0,1),{atk:4,def:1,hp:4});p.field[1]=unit('breakwater');assert.deepEqual(d.stats(g,0,1),{atk:4,def:2,hp:5});}
{const g=game('moon','fire'),p=g.players[0];play(g,'moonwell',-1);assert.equal(p.soul,1);assert.equal(p.blood,1);play(g,'eclipse',1);assert.equal(p.blood,0);const e=fight(g)[0];assert.equal(e.attack.def,2);assert.equal(e.attack.atk,4);}
{const g=game('moon','fire'),p=g.players[0];p.blood=2;p.soul=15;play(g,'archivist',0);assert.equal(p.blood,2);assert.equal(d.stats(g,0,1).atk,3);play(g,'seal',1);assert.equal(d.stats(g,0,1).atk,4);play(g,'count',2);assert.equal(p.blood,0);assert.equal(d.stats(g,0,2).atk,5);}
{const g=game('fire','water'),p=g.players[0];play(g,'market',-1);p.soul=0;play(g,'trick',1);assert.equal(p.soul,0);fight(g);assert(d.nextTurn(g));assert.equal(p.soul,2);assert.equal(p.landGift,null);}
{const g=game('water','fire'),p=g.players[0];play(g,'wake',-1);p.soul=3;play(g,'rivet',0);assert.equal(p.field[0].hp,4);play(g,'rivet',2);assert.equal(p.field[2].hp,3);}
const field=(g,side,ids)=>g.players[side].field=ids.map(id=>id?unit(id):null);
// A unit defeated on the left no longer confers its adjacency bonus in the centre.
{const g=game('fire','water');field(g,0,['knight','knight',null]);field(g,1,['ariadne','breakwater',null]);g.players[1].field[0].hp=1;const es=fight(g);
 assert(!es[0].countered);assert.equal(es[1].defense.def,1);assert.equal(es[1].defense.baseAtk,3);}
// Scheherazade defers lethal incoming damage independent of which player was attacking.
for(const side of [0,1]){
 const g=game(side?'fire':'moon',side?'moon':'fire');g.players[side].field[1]=unit('scheherazade');g.players[side].field[1].hp=1;g.players[1-side].field[1]=unit('knight');
 const hp=g.players.map(p=>p.field[1].hp),piles=g.players.map(p=>p.pile.length);
 const e=fight(g)[0];assert.equal(e.story,'paused');assert.deepEqual([e.damage,e.counter,e.countered],[0,0,false]);assert.deepEqual(g.players.map(p=>p.field[1].hp),hp);assert.deepEqual(g.players.map(p=>p.pile.length),piles);
 assert(d.nextTurn(g));assert(d.storyResumes(g,1));const r=fight(g)[0];assert.equal(r.story,'resumed');assert(!g.players[side].field[1]);assert.equal(g.storyDue[1],0);
}
{const g=game('moon','moon');for(const p of g.players){p.field[1]=unit('scheherazade');p.field[1].hp=1;}const e=fight(g)[0];assert.equal(e.story,'paused');assert(!g.players[0].field[1].storySpent);assert(g.players[1].field[1].storySpent);}
{const g=game('moon','water');g.players[0].field[1]=unit('scheherazade');g.players[1].field[1]=null;assert(!fight(g)[0].story);assert(!g.players[0].field[1].storySpent);}
// The same reserve follows a swapped/moved unit; a suspended pair can never be displaced.
{const g=game('water','moon');field(g,0,['rivet','nemo','ariadne']);const r=g.players[0].field[0];r.gear='gear';r.hp=2;g.players[0].tactic={id:'procession',lane:0};
 assert.deepEqual(d.nemoTargets(g,1),[0,2]);assert(!d.nemoSwap(g,1,1));assert(d.nemoSwap(g,1,0));assert.equal(g.players[0].field[1],r);assert.equal(g.players[0].tactic.lane,1);assert(!d.nemoSwap(g,0,2));assert.deepEqual(g.moves[0],{id:'nemo',side:0,from:1,to:0,reason:'nemo'});fight(g);assert(d.nextTurn(g));d.finishPreparation(g);assert(!d.nemoSwap(g,0,2));fight(g);assert(d.nextTurn(g));assert(d.nemoSwap(g,0,2));}
{const g=game('moon','water');field(g,0,['piper','attendant',null]);field(g,1,[null,'rivet',null]);play(g,'banquet',1);assert.equal(g.players[1].field[0].id,'rivet');assert.equal(g.moves[0].reason,'piper');const events=fight(g);assert.deepEqual(events.map(e=>[e.lane,e.defense?.id]),[[0,'rivet'],[1,undefined]]);}
{const g=game('fire','moon');field(g,0,[null,'knight',null]);field(g,1,['piper','attendant',null]);g.players[0].tactic={id:'trick',lane:1};d.finishPreparation(g);play(g,'banquet',1);assert.deepEqual(g.attacking,[true,false,false]);assert.equal(g.players[0].tactic.lane,0);const es=fight(g);assert.deepEqual(es.map(e=>[e.lane,e.attack.id,e.defense.id]),[[0,'knight','piper']]);}
{const g=game('moon','water');field(g,0,['piper','scheherazade',null]);field(g,1,[null,'rivet','nemo']);g.storyDue[1]=g.round;play(g,'banquet',1);assert.equal(g.moves.length,0);d.finishPreparation(g);assert.deepEqual(d.nemoTargets(g,2),[]);assert(fight(g).some(e=>e.lane===1&&e.story==='resumed'));}
{const g=game('fire','water');field(g,0,['lancer',null,'knight']);field(g,1,[null,'talos',null]);const es=fight(g);assert.deepEqual(g.moves,[{id:'talos',side:1,from:1,to:0,reason:'talos'}]);assert.deepEqual(es.map(e=>[e.lane,e.defense?.id]),[[0,'talos'],[2,undefined]]);}
{const g=game('fire','water');field(g,0,['lancer','lancer',null]);field(g,1,[null,'talos',null]);assert.deepEqual(fight(g).map(e=>e.defense?.id),[undefined,'talos']);}
{const g=game('fire','water');field(g,0,[null,'colossus',null]);field(g,1,[null,null,null]);let e=fight(g)[0];assert.equal(e.attack.atk,5);assert(g.players[0].field[1].charged);assert(d.nextTurn(g));fight(g);assert(d.nextTurn(g));e=fight(g)[0];assert(e.attack.charged);assert.equal(e.attack.atk,8);assert(!g.players[0].field[1].charged);}
{const g=game('fire','water');field(g,0,['knight','knight','knight']);field(g,1,['rivet','nike','ariadne']);const es=fight(g);assert.deepEqual(es.map(e=>e.protection),[2,0,2]);assert.equal(es[1].counter,0);assert(!es[1].countered);assert.equal(g.players[1].field[1].spentWings,5);assert.equal(es[1].deckBefore,es[1].deckAfter);}
{const g=game('fire','water');field(g,0,['knight',null,null]);field(g,1,['rivet','nike',null]);assert.equal(fight(g)[0].protection,0);}
// Redraw has no free copies or setup reconstruction. The exact current hand goes back after paying.
{const g=game('moon','fire'),p=g.players[0];p.pile=['heir','count','ring','seal','banquet','attendant','mourner'];p.hand=['archivist','piper'];
 assert(d.canShuffleHand(g,0));assert(!d.canShuffleHand(g,1));assert(!d.shuffleHand(g,1));assert(d.shuffleHand(g,0,()=>0));assert.equal(p.hand.length,5);assert.equal(p.pile.length,3);assert.deepEqual([...p.hand,...p.pile].sort(),['heir','count','ring','seal','banquet','attendant','archivist','piper'].sort());assert.deepEqual(p.lands,['crypt']);assert.equal(p.field[1].id,'attendant');assert(!p.placed);assert.equal(p.soul,1);
 d.finishPreparation(g);assert(d.canShuffleHand(g,1));assert(!d.canShuffleHand(g,0));d.finishPreparation(g);assert(!d.canShuffleHand(g,1));}
{const g=game();g.players[0].pile=['forge'];assert(d.canShuffleHand(g,0));assert(d.shuffleHand(g,0));assert.equal(g.phase,'end');assert.equal(g.winner,1);assert.equal(g.players[0].hand.length,5);}
{const g=game();g.players[0].pile=['rivet','forge','ariadne'];g.players[0].hand=['gear'];assert(d.shuffleHand(g,0));assert.equal(g.phase,'end');assert.equal(g.winner,1);assert.equal(g.players[0].hand.length,3);}
let matches=0,longest=0,shortest=Infinity,ended=[0,0,0],costMatches=Array(8).fill(0);const placements={},durations=[];
for(const a of keys)for(const b of keys)for(let n=0;n<50;n++){
 let seed=(n+1)*109+keys.indexOf(a)*9+keys.indexOf(b);const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const g=d.newGame(a,b,r),seen=new Set(),costs=new Set(),visit=()=>{for(const p of g.players)for(const u of p.field)if(u&&!seen.has(u)){seen.add(u);costs.add(d.cards[u.id].cost);placements[u.id]=(placements[u.id]||0)+1;}};visit();
 while(g.phase!=='end'){assert(g.round<=34);for(let i=0;i<2;i++){d.practiceTurn(g,r);visit();if(g.phase==='end')break;}if(g.phase==='end')break;assert(d.resolveCombat(g,r));for(const e of g.events){assert.equal(e.deckBefore-e.deckAfter,e.defense?0:e.damage);assert(e.attack.face>=0&&e.attack.face<=3);assert(e.guardFace>=0&&e.guardFace<=3);assert(e.defense||!e.countered);if(e.defense&&e.damage>=e.defense.hp)assert(!e.countered);}if(g.phase!=='end')assert(d.nextTurn(g));}
 for(const c of costs)costMatches[c]++;matches++;shortest=Math.min(shortest,g.round);longest=Math.max(longest,g.round);durations.push(g.round);ended[g.winner==='draw'?2:g.winner]++;
}
for(const id of allStages.flat())assert(placements[id]>0,'never summoned '+id);assert(costMatches[6]>=45);assert(costMatches[7]>=10);
console.log({matches,shortest,longest,medianExchanges:durations.sort((a,b)=>a-b)[225],ended,cost6Matches:costMatches[6],cost7Matches:costMatches[7],cost7Summons:Object.fromEntries(allStages.map(ids=>[ids[6],placements[ids[6]]]))});
if(!process.argv.includes('--engine-only')){
 const dir=path.join(__dirname,'../prototype/art'),gallery=fs.readFileSync(path.join(__dirname,'../prototype/illustrations/index.html'),'utf8');
 assert.deepEqual(fs.readdirSync(dir).filter(p=>p.endsWith('.webp')).sort(),all.map(id=>id+'.webp').sort(),'active art and catalog must agree');
 for(const id of all)assert.equal(fs.readFileSync(path.join(dir,id+'.webp')).toString('ascii',8,12),'WEBP');
 const arts=[...gallery.matchAll(/(<a\b[^>]*\bdata-card="(\w+)"[^>]*>)([\s\S]*?)<\/a>/g)];
 assert.deepEqual(arts.map(m=>m[2]).sort(),[...all].sort());
 assert.deepEqual(arts.filter(m=>m[1].includes('data-id=')).map(m=>m[2]).sort(),['piper','colossus','tinsoldier','nemo','talos'].sort());
 assert.equal(arts.filter(m=>m[1].includes('data-revised')).length,12);
 for(const [,tag,id,body] of arts){
   const c=d.cards[id],recipe=Object.values(d.decks).find(v=>v.name===c.faction);
   assert(tag.includes('art/'+id+'.webp'));assert(tag.includes('data-name="'+c.name+'"'));assert(tag.includes('data-kind="'+c.type+'"'));
   const info='비용 '+c.cost+(c.type==='유닛'?' · 공 '+c.atk+' · 방 '+c.def+' · 체 '+c.hp:'')+' · '+recipe.counts[id]+'장';
   assert(body.includes(info),id+' gallery stats');assert(body.includes(c.text),id+' gallery rules');
 }
 console.log('All 39 illustrations, gallery stats, copies and abilities match the engine.');
}
