'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = name => fs.readFileSync(path.join(__dirname,'../prototype',name),'utf8');
function simulate(attackerHP, defenderHP, reduced=false) {
  let now=0, id=0;
  const queue=new Map(), nodes=new Map(), frames=[], cues=[];
  const node=k=>{if(!nodes.has(k)) nodes.set(k,{
    addEventListener(){},setAttribute(){},querySelectorAll(){return [];},
    set innerHTML(v){if(k==='game') frames.push(v);}
  }); return nodes.get(k);};
  const matchMedia=()=>({matches:reduced});
  const c=vm.createContext({
    document:{getElementById:node,addEventListener(){}},window:{scrollTo(){},matchMedia,DuelSound:{muted:()=>false,play:s=>cues.push(s)}},
    matchMedia,performance:{now:()=>now},
    setTimeout(f,dt){queue.set(++id,{f,t:now+dt});return id;},clearTimeout(k){queue.delete(k);}
  });
  for(const file of ['battle.js','tetra.js','ui.js']) vm.runInContext(src(file),c);
  vm.runInContext(`Math.random=()=>0;mode='local';choices=['fire','fire'];game=Duel.newGame(...choices);game.players[0].field[1].hp=${attackerHP};game.players[1].field[1].hp=${defenderHP};Duel.finishPreparation(game);Duel.finishPreparation(game);enterPhase();`,c);
  while(queue.size){const [key,event]=[...queue].sort((a,b)=>a[1].t-b[1].t)[0];queue.delete(key);now=event.t;event.f();}
  return {frames,cues,screen:vm.runInContext('screen',c),round:vm.runInContext('game.round',c)};
}
for(const reduced of [false,true]) {
  for(const [name,a,b,cues] of [
    ['lethal first hit',3,1,['roll','land','hit','break']],
    ['surviving defender',3,3,['roll','land','hit','counter']],
    ['lethal counter',1,3,['roll','land','hit','counter','break']]
  ]) test(name+'; reduced motion '+reduced,()=>{
    const r=simulate(a,b,reduced);
    assert.deepEqual(r.cues,cues);
    assert.equal(r.frames.some(f=>f.includes('class="impact-label">파괴')),cues.includes('break'));
    assert(!r.frames.some(f=>f.includes('교전 확인')));
    assert.equal(r.screen,'handoff'); assert.equal(r.round,2);
  });
}
