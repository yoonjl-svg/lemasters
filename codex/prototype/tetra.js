'use strict';
// Orient a regular tetrahedron with its result facing the table, then project its other faces.
const Tetra = (() => {
  const v=[[0,-1,-.35355],[-.86603,.5,-.35355],[.86603,.5,-.35355],[0,0,1.06066]];
  const faces=[[0,1,2],[1,0,3],[0,2,3],[2,1,3]];
  const marks=[[],[[.33,.335,.335]],[[.26,.55,.19],[.26,.19,.55]],[[.56,.22,.22],[.21,.60,.19],[.21,.19,.60]]];
  function paint(value,x=.20,y=.50,z=.04) {
    const p=v.map(([a,b,c])=>{
      const e=a*Math.cos(y)+c*Math.sin(y), f=-a*Math.sin(y)+c*Math.cos(y);
      const g=b*Math.cos(x)-f*Math.sin(x), h=b*Math.sin(x)+f*Math.cos(x);
      const k=28/(1+.22*h);
      return [33+k*(e*Math.cos(z)-g*Math.sin(z)),37+k*(e*Math.sin(z)+g*Math.cos(z)),h];
    });
    return faces.map((idx,i)=>({i,t:idx.map(j=>p[j]),n:(value+i)%4})).sort((a,b)=>b.t.reduce((s,w)=>s+w[2],0)-a.t.reduce((s,w)=>s+w[2],0)).map(({i,t,n})=>{
      const area=Math.abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0]));
      const xy=(b,k)=>b.reduce((s,w,j)=>s+w*t[j][k],0).toFixed(2);
      return '<g class="facet f'+i+(n===0?' zero':'')+'"><polygon points="'+t.map(a=>a[0].toFixed(2)+','+a[1].toFixed(2)).join(' ')+'"/>'+marks[n].map(b=>'<ellipse cx="'+xy(b,0)+'" cy="'+xy(b,1)+'" rx="'+Math.min(3.1,Math.max(.35,area/500)).toFixed(2)+'" ry="'+Math.min(3.1,Math.max(.55,Math.sqrt(area)/13)).toFixed(2)+'"/>').join('')+'</g>';
    }).join('');
  }
  function die(n,kind='ivory',rolling=false){
    return '<svg viewBox="0 0 66 63" role="img" aria-label="'+(rolling?'사면체 굴리는 중':n+'눈')+'" class="tetra '+kind+(rolling?' rolling':'')+'" data-face="'+n+'">'+paint(n)+'</svg>';
  }
  function tumble(root){
    const nodes=Array.from(root.querySelectorAll('.tetra.rolling')),start=performance.now();
    if(!nodes.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    function frame(now){if(!nodes[0].isConnected)return;
      const t=Math.min(1,(now-start)/520),u=(1-t)*(1-t);
      nodes.forEach((el,i)=>{const s=i?-1:1;el.innerHTML=paint(+el.dataset.face,.20+u*5.9*s,.50+u*9*s,.04+u*2.9*s);});
      if(t<1)requestAnimationFrame(frame);
    }requestAnimationFrame(frame);
  }
  return {die,tumble};
})();
