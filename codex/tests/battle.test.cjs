const assert=require('node:assert/strict'), d=require('../prototype/battle.js');
const low=()=>0, high=()=>.99, unit=id=>({id,hp:d.cards[id].hp,gear:null}), game=(a='water',b='water')=>d.newGame(a,b,low);
const fight=(g,lane=1,r=low)=>{assert(d.toggleAttack(g,lane));assert(d.finishPreparation(g));assert(d.finishPreparation(g));assert(d.resolveCombat(g,r));return g.events[0]};
const keys=Object.keys(d.decks); assert.deepEqual(keys,['moon','fire','water']);assert.deepEqual(new Set(Object.values(d.cards).map(c=>c.faction)),new Set(['월','화','수']));
for(const k of keys){const r=d.decks[k], g=game(k,k);assert.equal(Object.values(r.counts).reduce((a,b)=>a+b,0),40);for(const id of Object.keys(r.counts))assert.equal(d.cards[id].faction,r.name);for(const p of g.players){assert.equal(p.hand.length,5);assert.equal(p.pile.length,33);assert.equal(p.field[1].id,r.vanguard);}}
{
 const g=game();let e=fight(g);assert.equal(e.defense.id,'rivet');assert.equal(e.counter,1);assert.equal(e.damage,1);assert.equal(e.deckBefore,e.deckAfter);
 assert(d.nextTurn(g));assert.equal(g.attacker,1);g.players[0].field[1].rest=99;
 assert(d.toggleAttack(g,1));assert(d.finishPreparation(g));g.players[0].hand.push('procession');assert(d.validTargets(g,g.players[0].hand.length-1).includes(1));assert(d.finishPreparation(g));assert(d.resolveCombat(g,low));e=g.events[0];assert.equal(e.defense.id,'rivet');assert.equal(e.counter,1);assert.equal(e.deckBefore,e.deckAfter);assert(d.nextTurn(g));
 e=fight(g);assert.equal(e.defense.id,'rivet');assert(g.players.every(p=>!p.field[1]));assert.equal(e.deckBefore,e.deckAfter);
}
{const g=game();g.players[1].field=[unit('rivet'),null,null];const e=fight(g);assert.equal(e.defense,null);assert(e.damage>0);assert.equal(e.deckBefore-e.deckAfter,e.damage);assert.equal(g.players[1].field[0].hp,3);}
{const g=game('moon','moon');const e=fight(g,1,high);assert.equal(g.players[0].blood,2);assert.equal(g.players[1].blood,2);assert.equal(e.deckBefore,e.deckAfter);}
{const g=game('fire','fire');g.players[0].tactic={id:'trick',lane:1};const e=fight(g);assert.equal(e.attack.raw,1);assert.equal(e.attack.face,6);}
{const g=game();g.players[0].field[0]=unit('relay');assert.equal(d.stats(g,0,1).atk,3);g.players[0].field=[unit('chanter'),unit('chanter'),null];assert.equal(d.stats(g,0,1).atk,2);}
// The base terrain and vanguard are both part of the forty, and foreign lands and cards are never playable.
for(const k of keys){
 const r=d.decks[k], g=game(k,k), p=g.players[0], counts={};
 for(const id of [...p.pile,...p.hand,...p.lands,p.field[1].id]) counts[id]=(counts[id]||0)+1;
 assert.deepEqual(counts,{...r.counts});
 assert.equal(Object.keys(counts).length,11);
 assert.deepEqual(Object.entries(counts).reduce((sum,[id,n])=>{sum[d.cards[id].type]=(sum[d.cards[id].type]||0)+n;return sum},{}),{지형:10,유닛:20,장비:5,전술:5});
 const illegal=Object.keys(d.cards).filter(id=>d.cards[id].faction!==r.name);for(const id of illegal){p.hand.unshift(id);assert.match(d.issue(g,0),/선택한 세력/);assert.deepEqual(d.validTargets(g,0),[]);assert(!d.play(g,0,-1));p.hand.shift();}
}
assert.throws(()=>d.newGame('mixed','moon'),RangeError);
const use=(g,id,lane)=>{const p=g.players[d.actor(g)];p.hand.unshift(id);assert(d.play(g,0,lane),id);};
{const g=game('moon','water'),p=g.players[0];use(g,'moonwell',-1);assert.equal(p.soul,1);assert.equal(p.blood,1);use(g,'eclipse',1);assert.equal(p.blood,0);const e=fight(g);assert.equal(e.attack.def,2);assert.equal(e.attack.atk,4);}
{const g=game('moon','moon');g.players[1].field[1]=unit('mourner');const e=fight(g);assert.equal(e.counter,2);assert.equal(g.players[1].blood,2);const h=game('moon','fire');h.players[1].field[1]=unit('sentinel');assert.equal(fight(h).defense.def,2);}
{const g=game('moon','fire'),p=g.players[0];p.blood=2;p.soul=12;use(g,'archivist',0);assert.equal(p.blood,2);assert.equal(d.stats(g,0,1).atk,3);use(g,'seal',1);assert.equal(d.stats(g,0,1).atk,4);assert.equal(d.stats(g,0,1).def,1);use(g,'count',2);assert.equal(p.blood,0);assert.equal(d.stats(g,0,2).atk,5);assert.equal(d.stats(g,0,1).atk,3);}
{const g=game('fire','water'),p=g.players[0];use(g,'market',-1);p.soul=0;use(g,'trick',1);assert.equal(p.soul,0);fight(g);d.nextTurn(g);assert.equal(p.soul,2);assert.equal(p.landGift,null);}
{const g=game('water','fire'),p=g.players[0];use(g,'wake',-1);assert.equal(p.soul,1);p.soul=3;use(g,'rivet',0);assert.equal(p.field[0].hp,d.cards.rivet.hp+1);use(g,'rivet',2);assert.equal(p.field[2].hp,d.cards.rivet.hp);}
{const fs=require('node:fs'),path=require('node:path');for(const id of Object.keys(d.cards)){const buf=fs.readFileSync(path.join(__dirname,'../prototype/art',id+'.webp'));assert.equal(buf.toString('ascii',8,12),'WEBP');}}
let matches=0,longest=0,shortest=Infinity,ended=[0,0,0];
for(let a of keys)for(let b of keys)for(let n=0;n<50;n++){
 let seed=(n+1)*109+keys.indexOf(a)*9+keys.indexOf(b), rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const g=d.newGame(a,b,rng);while(g.phase!=='end'){assert(g.round<=34);d.practiceTurn(g,rng);d.practiceTurn(g,rng);assert(d.resolveCombat(g,rng));for(const e of g.events)assert.equal(e.deckBefore-e.deckAfter,e.defense?0:e.damage);if(g.phase!=='end')assert(d.nextTurn(g));}matches++;shortest=Math.min(shortest,g.round);longest=Math.max(longest,g.round);ended[g.winner==='draw'?2:g.winner]++;
}console.log({regression:'passed',matches,shortest,longest,ended});
{
 const fs=require('node:fs'),path=require('node:path');
 const dir=path.join(__dirname,'../prototype/art');
 assert.deepEqual(fs.readdirSync(dir).filter(p=>p.endsWith('.webp')).sort(),Object.keys(d.cards).map(k=>k+'.webp').sort());
 const gallery=fs.readFileSync(path.join(__dirname,'../prototype/illustrations/index.html'),'utf8');
 const arts=[...gallery.matchAll(/class="card"( data-revised)? href="\.\.\/art\/(\w+)\.webp\?v=3"/g)];
 assert.deepEqual(arts.map(m=>m[2]).sort(),Object.keys(d.cards).sort());
 assert.equal(arts.filter(m=>m[1]).length,2);
 const g=game('water','water');g.players[0].field=[unit('chanter'),unit('breakwater'),null];assert.equal(d.stats(g,0,1).atk,4);assert.equal(d.stats(g,0,1).def,2);
}

assert.equal(Object.values(d.cards).filter(c=>c.type==='유닛').length,15);
