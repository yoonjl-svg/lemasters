const assert=require('node:assert/strict'), d=require('../prototype/battle.js');
const low=()=>0, high=()=>.99, unit=id=>({id,hp:d.cards[id].hp,gear:null}), game=(a='water',b='water')=>d.newGame(a,b,low);
const fight=(g,lane=1,r=low)=>{assert(d.toggleAttack(g,lane));assert(d.finishPreparation(g));assert(d.finishPreparation(g));assert(d.resolveCombat(g,r));return g.events[0]};
const keys=Object.keys(d.decks); assert.deepEqual(keys,['moon','fire','water']);assert.deepEqual(new Set(Object.values(d.cards).map(c=>c.faction)),new Set(['월','화','수']));
for(const k of keys){const r=d.decks[k], g=game(k,k);assert.equal(Object.values(r.counts).reduce((a,b)=>a+b,0),24);for(const id of Object.keys(r.counts))assert.equal(d.cards[id].faction,r.name);for(const p of g.players){assert.equal(p.hand.length,5);assert.equal(p.pile.length,18);assert.equal(p.field[1].id,r.vanguard);}}
{
 const g=game();let e=fight(g);assert.equal(e.defense.id,'rivet');assert.equal(e.counter,1);assert.equal(e.damage,1);assert.equal(e.deckBefore,e.deckAfter);
 assert(d.nextTurn(g));assert.equal(g.attacker,1);g.players[0].field[1].rest=99;
 assert(d.toggleAttack(g,1));assert(d.finishPreparation(g));g.players[0].hand.push('procession');assert(d.validTargets(g,g.players[0].hand.length-1).includes(1));assert(d.finishPreparation(g));assert(d.resolveCombat(g,low));e=g.events[0];assert.equal(e.defense.id,'rivet');assert.equal(e.counter,1);assert.equal(e.deckBefore,e.deckAfter);assert(d.nextTurn(g));
 e=fight(g);assert.equal(e.defense.id,'rivet');assert(g.players.every(p=>!p.field[1]));assert.equal(e.deckBefore,e.deckAfter);
}
{const g=game();g.players[1].field=[unit('rivet'),null,null];const e=fight(g);assert.equal(e.defense,null);assert(e.damage>0);assert.equal(e.deckBefore-e.deckAfter,e.damage);assert.equal(g.players[1].field[0].hp,3);}
{const g=game('moon','moon');const e=fight(g,1,high);assert.equal(g.players[0].blood,2);assert.equal(g.players[1].blood,2);assert.equal(e.deckBefore,e.deckAfter);}
{const g=game('fire','fire');g.players[0].tactic={id:'trick',lane:1};const e=fight(g);assert.equal(e.attack.raw,1);assert.equal(e.attack.face,6);}
{const g=game();g.players[0].field[0]=unit('relay');assert.equal(d.stats(g,0,1).atk,3);g.players[0].field=[unit('chanter'),unit('talisman'),null];assert.equal(d.stats(g,0,1).atk,3);}
let matches=0,longest=0,shortest=Infinity,ended=[0,0,0];
for(let a of keys)for(let b of keys)for(let n=0;n<50;n++){
 let seed=(n+1)*109+keys.indexOf(a)*9+keys.indexOf(b), rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const g=d.newGame(a,b,rng);while(g.phase!=='end'){assert(g.round<=25);d.practiceTurn(g,rng);d.practiceTurn(g,rng);assert(d.resolveCombat(g,rng));for(const e of g.events)assert.equal(e.deckBefore-e.deckAfter,e.defense?0:e.damage);if(g.phase!=='end')assert(d.nextTurn(g));}matches++;shortest=Math.min(shortest,g.round);longest=Math.max(longest,g.round);ended[g.winner==='draw'?2:g.winner]++;
}console.log({regression:'passed',matches,shortest,longest,ended});
