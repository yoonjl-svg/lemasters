/**
 * Materials · Prism Dragon / landing
 * Draw only the animated foreground. The #table under this canvas owns the
 * walnut colour, grain, lighting, safe areas and responsive transform.
 * Call once with the already-mounted deck selector. The returned function
 * restores the board immediately and is safe to call more than once.
 */
const DURATION_MS = 3200;
const playing = new WeakMap();

export function playPrismLanding({ table, titleSvg, soundOn = () => false }) {
  const noop = () => {};
  if (!table || !titleSvg || !table.isConnected || playing.has(table)) return noop;
  const board = table.querySelector('#board');
  const overlay = table.querySelector('#ov');
  const canPlay = () =>
    table.isConnected && board?.isConnected && !document.hidden &&
    board.querySelector('.select h1.logo svg') &&
    !overlay?.childElementCount && !document.querySelector('#rotate:not([hidden])');
  if (!canPlay() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return noop;

  const { canvas, prepare, paintAt } = createScene();
  const originalOpacity = board.style.opacity;
  const wasInert = board.inert;
  const previousFocus = document.activeElement;
  const cancel = new AbortController();
  let raf = 0, timer = 0, done = false, audio = null, start = 0;
  const stop = () => {
    if (done) return;
    done = true;
    playing.delete(table);
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    cancel.abort();
    if (audio) audio.pause();
    const hadFocus = document.activeElement === canvas;
    canvas.remove();
    board.style.opacity = originalOpacity;
    board.inert = wasInert;
    if (hadFocus && previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
  };
  const skip = event => {
    if (event.type === 'keydown' && !['Escape', 'Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  const tick = now => {
    if (done) return;
    const elapsed = Math.max(0, now - start);
    if (elapsed >= DURATION_MS || !canPlay()) return stop();
    try {
      if (audio && !audio.paused && !soundOn()) audio.pause();
      paintAt(elapsed / 1000);
      raf = requestAnimationFrame(tick);
    } catch (error) {
      stop();
      console.warn('Prism intro stopped', error);
    }
  };

  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', '인트로 건너뛰기');
  canvas.tabIndex = 0;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:100;display:block;background:transparent;touch-action:manipulation;cursor:pointer';
  const options = { signal: cancel.signal };
  canvas.addEventListener('click', skip, options);
  window.addEventListener('keydown', skip, { ...options, capture: true });
  document.addEventListener('visibilitychange', stop, options);
  window.addEventListener('pagehide', stop, options);
  window.addEventListener('resize', stop, options);
  playing.set(table, stop);
  table.appendChild(canvas);
  board.style.opacity = '0';
  board.inert = true;
  // Fail open if SVG decoding does not complete, including on a suspended tab.
  timer = window.setTimeout(stop, 1500);
  prepare(titleSvg, table.clientWidth, table.clientHeight).then(() => {
    if (done || !canPlay()) return stop();
    clearTimeout(timer);
    timer = window.setTimeout(stop, DURATION_MS + 250);
    paintAt(0);
    start = performance.now();
    raf = requestAnimationFrame(tick);
    if (soundOn()) {
      try {
        audio = new Audio(new URL('./prism-chime.m4a', import.meta.url).href);
        // A blocked autoplay attempt must never delay the first screen.
        void audio.play().catch(() => {});
      } catch { /* Visual-only playback remains available. */ }
    }
  }).catch(error => {
    stop();
    console.warn('Prism intro could not load', error);
  });
  return stop;
}

function createScene() {


  const W=1920,H=888,cv=(w,h)=>{let a=document.createElement('canvas');a.width=w;a.height=h;return a},ctx=c=>c.getContext('2d'),cn=cv(W,H),g=ctx(cn);
  const {cos,sin,PI,max,min,abs}=Math,clamp=x=>max(0,min(1,x)),ramp=(s,e,t)=>clamp((t-s)/(e-s)),sm=(s,e,t)=>{let a=ramp(s,e,t);return a*a*(3-2*a)},mix=(x,y,r)=>x+(y-x)*r,soft=(s,e,t)=>{let a=ramp(s,e,t);return a*a*a*(10+a*(6*a-15))};
  const ink='#111923',pearl='#fbf5e8',bond='#d9cba8',outline='rgba(246,238,220,.58)'
  function path(p,d,col,w){let a=typeof d==='string'?new Path2D(d):d;if(w){p.lineWidth=w;p.strokeStyle=col;p.stroke(a)}else{p.fillStyle=col;p.fill(a)}}
  function cir(p,x,y,r,k){p.fillStyle=k;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()}
  function inside(f){g.save();f();g.restore()}
  function pivot(x,y,angle,f){inside(()=>{g.translate(x,y);g.rotate(angle);g.translate(-x,-y);f()})}
  function alpha(a,f){if(a<=0)return;inside(()=>{g.globalAlpha*=clamp(a);f()})}
  function srcImage(src){return new Promise((yes,no)=>{let img=new Image();img.onload=()=>yes(img);img.onerror=no;img.src=src})}
  let bits={},I={},atom=cv(54,54)
  function net(k,d,facets,opts={}){
   let outlinePath=new Path2D(d),nodes=glass[0].map(([x,y])=>g.isPointInPath(outlinePath,x,y,'evenodd'))
   let c1=glass[0].filter((_,j)=>nodes[j]),edge=new Path2D()
   for(let [i,j] of glass[1])if(nodes[i]&&nodes[j]){edge.moveTo(...glass[0][i]);edge.lineTo(...glass[0][j])}
   bits[k]={d:outlinePath,c1,edge,facets,opts}
  }
  function paint(k){
   let {d,c1,edge,facets,opts}=bits[k]
   inside(()=>{
   g.strokeStyle=ink;g.lineWidth=opts.rim||6;g.lineJoin='round';g.stroke(d)
   g.fillStyle=opts.fill||ink;g.fill(d,'evenodd');
   if(facets)for(let [f,a,w] of facets)path(g,f,a,w);
   g.lineWidth=1.12;g.strokeStyle=outline;g.stroke(d)
   g.lineWidth=2.02;g.strokeStyle=bond;g.lineCap='round';g.stroke(edge)
   for(let [x,y] of c1)g.drawImage(atom,x-3.36,y-3.36,6.72,6.72)
   })
  }

  let padX = 0, padY = 0
  async function prepare(source, width, height) {
    const ratio = Math.max(1.25, Math.min(2.7, width / (height || 1)))
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const root = doc.documentElement
    if (root.localName !== 'svg' || root.children.length !== 4 ||
        root.getAttribute('viewBox') !== '0 0 1143 250' ||
        !root.children[2].querySelector('circle')) throw new Error('Unexpected title.svg layout')
    async function layer(which) {
      const svg = root.cloneNode(true)
      svg.setAttribute('width', '3429')
      svg.setAttribute('height', '750')
      if (which === 'word') svg.lastElementChild.remove()
      if (which === 'emblems') { svg.children[2].remove(); svg.children[1].remove() }
      const text = new XMLSerializer().serializeToString(svg)
      const image = await srcImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text))
      const surface = cv(1715, 375)
      ctx(surface).drawImage(image, 0, 0, surface.width, surface.height)
      return surface
    }
    const layers = await Promise.all(['all', 'word', 'emblems'].map(layer))
    I = {whole:layers[0], word:layers[1], chips:layers[2]}
    readAtoms(root)
    startMesh()
    padX = Math.max(0, Math.round((H * ratio - W) / 2))
    padY = Math.max(0, Math.round((W / ratio - H) / 2))
    cn.width = W + 2 * padX
    cn.height = H + 2 * padY
    g.translate(padX, padY)
  }

  // The glass lattice, jointed limbs and three articulated wing membranes.
  const lerpPt=([x,y],[u,v],s)=>[mix(x,u,s),mix(y,v,s)],off=([x,y],a,b)=>[x+a,y+b]
  function line(v,clr,w=0,close=false){
   let p=new Path2D();p.moveTo(...v[0]);for(let i=1;i<v.length;i++)p.lineTo(...v[i]);if(close)p.closePath();path(g,p,clr,w)
  }
  function stone([x,y],s=3.56){g.drawImage(atom,x-s,y-s,2*s,2*s)}
  function strand(l,r=3,clr=bond,w=1.95){
   line(l,clr,w);for(let p of l)stone(p,r)
  }
  function startMesh(){
   let a=ctx(atom),r=a.createRadialGradient(18,16,0,18,16,40);r.addColorStop(0,'white');r.addColorStop(.45,pearl);r.addColorStop(1,'#b9a782');cir(a,27,27,26.5,r)
   net('trunk','M-73 -82 L-60 -95 L-29 -87 L-9 -93 L15 -86 L46 -87 Q73 -85 96 -65 L106 -59 Q79 -60 50 -59 L10 -54 L-32 -47 Q-64 -48 -73 -68Z',[['M-72 -70 L-37 -83 L-20 -49 L-59 -55Z','#497d9033']])
   net('skull','M-109 6L-105 -4 L-78 -10 L-64 -14 L-53 -26 L-32 -30 L0 -57 L-10 -30 L48 -50 L5 -17 L35 -14 L8 -5 L19 9 L-14 1 L-37 -1 L-74 9 L-103 10Z M-72 -9L-26 -21L-44 -7L-60 -6Z',[['M-84 -5L-38 -26L-28 -20L-61 -4Z','#658ab044']],{rim:3})
   net('chin','M-104 10L-66 8L-40 1L-19 0 L-32 8L-75 18L-96 16Z',null,{rim:1.75})
   // A forearm carries the knuckle. The three membrane bays trail the downstroke.
   const sail=[[-21,-84],[0,-166],[31,-222],[76,-246],[140,-263],[208,-272],[170,-243],[148,-219],[135,-195],[135,-175],[147,-157],[127,-158],[109,-153],[98,-139],[96,-121],[103,-110],[81,-119],[50,-117],[20,-103]]
   const gaps=[[[0,-114],[13,-157],[39,-205],[69,-227]],[[14,-108],[85,-220],[119,-236],[82,-181]],[[47,-121],[125,-215],[145,-226],[111,-183],[88,-142]]]
   let polygon=new Path2D()
   for(let ps of [sail,...gaps]){polygon.moveTo(...ps[0]);for(let p of ps.slice(1))polygon.lineTo(...p);polygon.closePath()}
   let verts=glass[0].map(([x,y])=>g.isPointInPath(polygon,x,y,'evenodd')?[x,y]:null)
   let conn=glass[1].filter(([a,b])=>verts[a]&&verts[b])
   bits.sail={sail,gaps,verts,conn,c1:verts.filter(Boolean)}
  }
  function wing(phase,tuck,far){
   let {sail,gaps,verts,conn}=bits.sail;
   let angle=phase+(far ? .122:0)
   let drop=u=>.5-.5*cos(angle-u*1.09-.148*sin(angle-u*.7)),hi=drop(.13)
   function move([x,y]){
    let h=(-y-84)/188,u=clamp((x+21)/229),v=drop(u)
    let yy=(y+84)*(1-.68*v)+h*(34*v)+52*u*v
    let xx=x+21+(25*h+33*(1-u)*h)*v+u*(1-u)*42*v
    let fold=tuck*(1-.24*u)
    let X=mix(xx,(x+21)*.73+h*83,fold)
    let Y=mix(yy,(y+84)*.45+(x+21)*.08,tuck)
    if(far){X=.81*X+.60*Y-9*h;Y=.91*Y-.221*xx-2}
    return [X-23,Y-81]
   }
   let outer=sail.map(move),gapsT=gaps.map(v=>v.map(move))
   line(outer,ink,5,true);line(outer,far?'#243047':'#1a2331')
   line([outer[0],outer[2],outer[5]],far?'#314060':'#253747')
   line([outer[0],outer[4],outer[10]],'#7465b32f')
   for(let ps of gapsT)line(ps,ink)
   line(outer,outline,1.24,true)
   let vv=verts.map(p=>p&&move(p)),p=new Path2D()
   for(let [a,b] of conn){p.moveTo(...vv[a]);p.lineTo(...vv[b])}
   path(g,p,far?'#b2a9ab':bond,1.9)
   for(let v of vv)if(v)stone(v,far?2.85:3.29-.27*hi-.25*tuck)
   line(outer.slice(0,6),pearl,1.6);for(let j of [0,1,2,3,5])stone(outer[j],j===2?4.55:2.74)
  }
  function cubic(a,b,c,d,u){let e=lerpPt(a,b,u),f=lerpPt(b,c,u),h=lerpPt(c,d,u);return lerpPt(lerpPt(e,f,u),lerpPt(f,h,u),u)}
  function spine(at,n,rad,neck=false){
   let mid=[],out=[],inn=[],cx=[]
   for(let i=0;i<=n;i++){
    let u=i/n,p=at(u),a=at(u-.001),b=at(u+.001),angle=Math.atan2(b[1]-a[1],b[0]-a[0])
    mid.push(p)
    let r=rad(u),v=[-sin(angle),cos(angle)]
    let o=s=>off(p,v[0]*r*s,v[1]*r*s)
    out.push(o(.87+.085*cos(i*4.1)));inn.push(o(-.86-.096*cos(i*3.4)))
    cx.push(o(.19*cos(i*1.7)))
    if(neck&&i>1&&i<n-1&&i%3===0){
     let peak=off(o(2.18),8,-5),base=off(o(.78),-2,-8)
     line([o(.61),peak,base],'#233349');strand([o(.61),peak,base],2.45)
    }
   }
   let contour=out.concat(inn.slice().reverse())
   line(contour,ink);line(contour,outline,1.4,true)
   if(neck)line(inn.concat(cx.slice().reverse()),'#34445e88')
   let k=neck ? n:Math.floor(n*.67)
   for(let i=1;i<=n;i++){
    if(i<=k){
     let chain=i%2?[out[i-1],inn[i]]:[inn[i-1],out[i]]
     line([chain[0],cx[i],chain[1]],bond,1.9)
     if(i%2===0||neck)stone(cx[i],neck ? 3.5:2.8)
    }else line([i%2?out[i-1]:inn[i-1],i%2?inn[i]:out[i]],bond,1.71)
    line([out[i-1],out[i]],bond,1.8);line([inn[i-1],inn[i]],bond,1.8)
    let size=neck ? 3.6:3.27-.87*i/n
    if(i<k||i%2===0)stone(out[i],size)
    if(i<k||i%2===1)stone(inn[i],size)
   }
  }
  function talon(a,b,c,d,far=false){
   let joint=[a,b,c,d]
   line(joint,ink,12)
   let m=lerpPt(a,b,.52)
   let lo=off(m,9,1),hi=off(m,-8,-2)
   line([a,lo,b,hi],far?'#232f40':'#283b49')
   strand([a,lo,b,hi,a],3.3);strand([b,off(lerpPt(b,c,.51),-3,2),c,lerpPt(c,d,.59),d],3.06)
   strand([b,off(lerpPt(b,c,.51),4,-2),c],2.81);stone(m,3.31)
   let end=off(d,-11,3)
   strand([off(d,6,1),d,end],2.75)
   line([off(d,-14,.5),off(d,-19,6),end,off(d,-3,2)],pearl,1.55)
  }
  function displayDragon(t,loc){
   let {air,fire,jaw,rise,phase,tuck,scale,x,y,angle,dir}=loc
   let {tilt,h}=gaze(loc)
   let pt=null
   inside(()=>{
   g.translate(x,y);g.scale(dir*scale,scale);g.rotate(angle);g.translate(0,68);g.lineCap='round';g.lineJoin='round'
   whip(t,air,rise)
   alpha(.80,()=>wing(phase,tuck,true))
   alpha(.69,()=>limbs(loc,true))
   paint('trunk')
   limbs(loc,false)
   spine(u=>cubic([-46,-70],[-103,-71],off(h,61,-7+fire*8),h,u),12,u=>21-11*u-3*sin(u*PI),true)
   inside(()=>{g.translate(...h);g.rotate(-tilt)
   pivot(-25,3,-jaw*.254,()=>{paint('chin');strand([[-97,14],[-82,13],[-67,12],[-52,9],[-34,5]],2.34)})
   paint('skull')
   path(g,'M-71 -8L-29 -20L-47 -5L-62 -3Z',ink)
   path(g,'M-64 -9L-39 -16L-51 -8L-59 -7Z','#f4c06d')
   cir(g,-55,-10,3.05,'#fff2ad');cir(g,-98,1,2.8,ink)
   let p=new DOMPoint(-100,9+10.3*jaw).matrixTransform(g.getTransform());pt=[p.x-padX,p.y-padY]
   })
   wing(phase,tuck,false)
   inside(()=>{g.translate(-57,-73)
   line([[0,-22],[15,0],[0,21],[-15,0]],ink)
   line([[0,-16],[10.5,0],[0,15],[-10.5,0]],'#e5b670',2.25,true)
   line([[0,-11],[7,-1],[-7,-1]],'#c1e5eb')
   line([[0,11],[7,1],[-7,1]],'#947fc5')})
   })
   return pt
  }

  // Continuous pose tracks. The art and timing are still in the coordinates of the first cut.
  function channel(keys,u){
   if(u<=keys[0][0])return keys[0][1]
   for(let i=1;i<keys.length;i++){
    let [b,B,db=0]=keys[i]
    if(u>b)continue
    let [a,A,da=0]=keys[i-1],dt=b-a,h=(u-a)/dt,j=1-h
    return A+(B-A)*h*h*(3-2*h)+h*j*dt*(da*j-db*h)
   }
   return keys[keys.length-1][1]
  }
  // f is a continuous time coordinate in 1/30 s, never a rounded frame index.
  const landX=[[0,261,-22.6],[7,82,-22.5],[12,6.9,-6.3],[14.4,0],[51.3,0],[58,-28,-8.3],[65,-101,-11.5],[74,-191,-9]]
  const landY=[[0,-442,35.8],[6.75,-205,31.7],[11.3,-69,24],[13.8,-11.35,13.2],[15.2,1.05,6.15],[17.65,9.65],[21.8,-2.12],[26.1,1.9],[35.6,-.54],[42.4,-1.2],[48.5,8.35],[50.65,0,-9.8],[55.3,-112,-32.8],[60.5,-281,-29.5],[65,-447,-44],[72,-764,-39.3]]
  const pitch=[[0,-.20,-.003],[5.4,-.217],[12.4,.037,.037],[14.8,.087],[17.6,-.035],[21.3,.033],[27.8,-.009],[38,.004],[44.3,.019],[48.8,-.046],[52.5,.118,.055],[58,.246],[65,.19],[72,.223]]
  const stroke=[[0,-1.53,.58],[4,.35,.36],[9.65,3.57,.5],[13.05,5.4,.48],[17.35,6.76],[22.3,6.03],[29.7,6.87],[36.5,6.75],[42,6.54],[47,6.14],[50,6.64,.39],[55.8,9.85,.57],[61.9,12.89,.45],[67.45,16.05,.48],[74,19.22,.46]]
  const sailFold=[[0,.078],[6.7,.03],[11.8,.145],[15.4,.016],[22.62,.747],[30.6,.485],[36.2,.496],[42.8,.57],[49.75,.01],[56,.02],[61.4,.119],[71,.015]]
  function gesture(t){
   let f=30*t,scale=.729
   let incline=channel(pitch,f),rise=sm(48.5,59,f)
   let air=1-sm(8.2,15,f)+sm(51,58,f)
   let shift=channel(landY,f),x=1004+channel(landX,f),y=T0+45*S-68*scale+shift
   y -= padY * (1 - sm(0,12,f) + sm(54,69,f))
   let fire=sm(20.8,26.4,f)-sm(40.4,47.6,f)
   let jaw=sm(20.4,23.65,f)-sm(37.5,43.9,f)
   let phase=channel(stroke,f),tuck=channel(sailFold,f)
   return {f,air,sink:shift/scale,fire,jaw,rise,phase,tuck,scale,x,y,angle:incline,dir:1}
  }
  function limbs(pose,far){
   const {air,sink,scale,x,angle,f}=pose
   let extra=far?14:0
   const attach=(front)=>{
    let reach=front ? [-53+extra,-3]:[51+extra,-2]
    let arrival=(front ? 15.28:14.53)+(far ? .235:0),lift=(front ? 49.15:50.63)+(far ? .21:0)
    let softKnee=sm(arrival-2.7,arrival,f)*(1-sm(lift,lift+3,f))
    let slack=1-sm(arrival-6.05,arrival,f)+sm(lift,lift+6.1,f)
    let dx=reach[0]+(1004-x)/scale,dy=reach[1]+68-sink
    let ground=[dx*cos(angle)+dy*sin(angle),dy*cos(angle)-dx*sin(angle)-68]
    let lag=front ? 0:.68,up=sm(lift,lift+5.9,f)
    let float=[reach[0]+slack*(front ? 32:38)+4*air*sin(f*.464-lag),reach[1]-(front ? 11:14)*slack+4*air*cos(f*.555-lag)-3*up]
    let claw=lerpPt(float,ground,softKnee)
    let compress=softKnee*(max(-7,min(17,sink))+(front ? -1:1)*sin(angle)*46)
    return {claw,slack,compress}
   }
   let fr=attach(true),bk=attach(false)
   let f1=[-55+extra,-68],f2=[-36+extra+7*fr.slack+fr.compress*.48,-37-fr.compress*.44-6*fr.slack],f3=off(fr.claw,-1+5*fr.slack,-13+1.4*fr.slack)
   let b1=[56+extra,-72],b2=[31+extra+17*bk.slack-bk.compress*.41,-41-bk.compress*.42-3*bk.slack],b3=off(bk.claw,9,-15)
   talon(f1,f2,f3,fr.claw,far);talon(b1,b2,b3,bk.claw,far)
  }
  function whip(t,air,launch){
   let f=t*30
   let point=u=>{
    let [x,y]=cubic([62,-72],[188,-42],[239,20],[314,-91],u)
    let q=f-u*4.25
    let settle=channel([[0,-14],[6.3,-29],[11.85,-41],[14.4,-31,-1],[18.5,5],[23,-7],[29,2],[36.8,-2],[42,0],[48.5,-18],[51,-3,9],[56,63],[61,107],[67,84],[74,105]],q)
    let ripple=21.3*sin(5.68*t-4.9*u)+6.4*sin(10*t-6.4*u)
    return [x-u*u*(16*air+9*launch)+5*u*sin(5*t-4*u),y+u*(-22.4*sin(2.25*u)+ripple)+u*u*settle]
   }
   spine(point,24,u=>12.4*(1-u)**2+1.92)
   let [x,y]=point(1),[a,b]=point(.97)
   inside(()=>{g.translate(x,y);g.rotate(Math.atan2(y-b,x-a))
   line([[-10,0],[10,-9],[39,0],[13,9]],'#1f2b42')
   strand([[-6,0],[10,-7.6],[38,0],[13,8],[-6,0]],2.52)
   strand([[11,-6],[18,0],[11,7]],2.89)
   line([[19,0],[26,-2],[34,0],[24,2]],'#bc9bde')
   })
  }
  function gaze(p){
   let {f,angle}=p
   let hx=-137+channel([[0,1],[10,-4],[15.9,0,2.4],[20.5,12],[26,-3.8],[29,-1.48],[39,-3.4],[46,4],[50,7],[59,-2],[72,-5]],f)
   let hy=-172+channel([[0,12],[10,8],[14.9,1],[17.9,9],[21.48,-20],[26.6,-6],[32.5,-9.3],[39,-7.8],[46,.33],[49.9,5.4],[56,-15],[62,-12],[70,-16]],f)
   let tilt=angle*.60+channel([[0,.066],[7,.157],[13.7,.025],[17.65,.111],[21.24,-.209],[26.4,-.018],[33,-.042],[39,-.026],[44,.035],[49.5,.09],[57.7,-.23],[66,-.12],[74,-.204]],f)
   return {h:[hx,hy+angle*86],tilt}
  }

  // Breath and assembly use the actual coordinates in client/title.svg.
  const colors=['#df7066','#eda85a','#efda83','#82c4a6','#6fa9d2','#a290cb']
  const T0=421,T1=319,S=1.20,LEFT=(1920-1143*S)/2
  function stream(pt,f,target){
   if(f<=22||f>=46)return
   let end=channel([[22,0,.102],[25,.367,.129],[28,.82,.172],[29,1,.19]],f),start=channel([[37,0,.065],[43,.545,.12],[46,1,.18]],f)
   let [x,y]=pt,[u,v]=target
   let a=[mix(x,u,.42),y+(v-y)*.108],b=[mix(x,u,.90),y+(v-y)*.17]
   let curve=j=>{let v=cubic(pt,a,b,target,j);v[1]+=sin(j*PI)*2.1*sin(.45*f-5*j);return v}
   for(let col=0;col<6;col++){
    let prev=null
    for(let j=0;j<=124;j++){
     let s=mix(start,end,j/124)
     let [X,Y]=curve(s),[x0,y0]=curve(s-.001),[x1,y1]=curve(s+.001)
     let th=Math.atan2(y1-y0,x1-x0)
     let offset=(col-2.5)*(.52+.66*s)*(-3.38)
     X=(X-offset*sin(th));Y=Y+offset*cos(th)
     if(prev){
      let [m,n]=prev
      g.fillStyle=colors[col];g.fillRect(min(m,X)-2,min(n,Y)-2,4+abs(m-X),4+abs(n-Y))
     }
     prev=[X,Y]
    }
   }
  }
  function title(f,c){
   if(f>=54){g.drawImage(I.whole,0,0,1143,250);return}
   if(f>8&&f<44)perch(f)
   if(f>=28.5)assemble(f,c)
   if(f>=42)inside(()=>{
   let p=sm(42,54,f),h=456*p
   g.beginPath();g.rect(571.5-h,166,2*h,85);g.clip()
   g.drawImage(I.chips,0,0,1143,250)
   })
  }
  function paintAt(t){
   let f=t*30
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high'
   g.clearRect(-padX,-padY,cn.width,cn.height)
   let top=mix(T0,T1,soft(53,73,f)),c=161
   inside(()=>{g.translate(LEFT,top);g.scale(S,S);title(f,c)})
   if(f<73){
   let pose=gesture(t)
   let pt=displayDragon(t,pose)
   stream(pt,f,[LEFT+S*c,top+S*50.5])
   }
  }

  let team=[],crosslink=[],plate=[]
  function readAtoms(root){
   let g2=root.children[2],read=(n,keys)=>keys.map(i=>+n.getAttribute(i))
   team=[...g2.children[1].children].map(n=>read(n,['cx','cy','r']))
   crosslink=[...g2.children[0].children].map(n=>read(n,['x1','y1','x2','y2']))
   plate=team.filter(([x,y])=>x>=566&&x<656&&y<51).sort((a,b)=>a[0]-b[0])
  }
  function perch(f){
   let pts=[]
   for(let [x,y,r] of plate){
   let grow=sm(8.4,12.2,f-abs(x-608)*.073)
   if(grow>0)pts.push([x,y,r*grow])
   }
   if(pts.length>1){
   line(pts.map(([x,y])=>[x,y]),bond,1.78)
   let v=sm(9.2,14.7,f)
   line([[608-v*45,44.2],[608+v*45,44.2]],outline,1.12)
   }
   for(let [x,y,r] of pts)stone([x,y],r)
  }
  function assemble(f,c){
   let reach=1002
   let start=(x,y)=>28.4+18.3*((abs(x-c)+abs(y-48)*.63)/reach)**.96
   const radius=time=>reach*(max(0,(time-28.4)/18.3))**(1/.96)
   let far=radius(f-3.75)
   if(far>0)inside(()=>{
    g.beginPath();for(let y=22;y<=166;y+=2){
      let w=far-abs(y-48)*.63
      if(w>0)g.rect(c-w,y,2*w,2.02)
    }
    g.clip();g.drawImage(I.word,0,0,1143,250)
   })
   if(f>=53)return
   let link=new Path2D()
   for(let [x,y,a,b] of crosslink){
   let u=start(x,y),v=start(a,b),age=f-max(u,v)
   if(age<=.45||age>4.3)continue
   let d=sm(.45,2.45,age)
   if(u<v){link.moveTo(x,y);link.lineTo(mix(x,a,d),mix(y,b,d))}
   else{link.moveTo(a,b);link.lineTo(mix(a,x,d),mix(b,y,d))}
   }
   g.lineCap='round';path(g,link,bond,1.87)
   for(let [x,y,r] of team){
    let age=f-start(x,y)
    if(age<=0||age>4.54)continue
    let scale=sm(0,2.13,age)
    stone([x,y],r*scale)
   }
  }


  return { canvas: cn, prepare, paintAt };
}

// Only the atoms used by this dragon and the edges between them.
const glass = [
  [
    [44.84,-122.87],[44.65,-122.94],[41.03,-133.33],[47.8,-139.27],[55.56,-132.36],[47.84,-140.67],[55.34,-147.72],[63.27,-142.16],
    [69.11,-121.3],[59.44,-120.42],[68.98,-130.03],[36.09,-119.47],[30.16,-123.88],[22.12,-131.93],[22.92,-137.36],[32,-139.87],
    [73.86,-134.38],[82.37,-131.79],[81.65,-124.46],[71.1,-119.5],[63.44,-155.96],[33.91,-147.18],[29.01,-152.25],[87.17,-135.27],
    [53.5,-85.41],[35.84,-111.96],[89.27,-118.35],[92.42,-133.73],[96.03,-125.59],[29.36,-157.28],[38.52,-163.63],[31.23,-109.06],
    [23.26,-112.03],[45.84,-79.42],[37.09,-84.49],[58.72,-84.13],[89.25,-117.68],[39.53,-167.35],[44.26,-169.18],[69.37,-70.15],
    [60.22,-71.54],[74.03,-78.79],[14.89,-127.69],[11.18,-128.81],[7.37,-139.25],[55.02,-66.21],[45.15,-73.63],[70.06,-163.17],
    [18.53,-117.18],[-0.6,-121.58],[-4.21,-133.26],[5.36,-139.47],[1.1,-121.43],[70.74,-60],[54.99,-65.86],[72.09,-65.98],
    [86.85,-68.77],[88.21,-69.21],[9.15,-113.06],[18.83,-102.93],[14.18,-102.63],[46.49,-58.65],[36.68,-63.9],[35.44,-68.02],
    [32.86,-83.19],[35.41,-68.05],[30.69,-77.75],[-0.88,-121.39],[50.55,-181.26],[-1.35,-147.18],[50.54,-181.32],[56.89,-188.79],
    [20.2,-76.57],[3.67,-156.26],[94.35,-149.63],[98.75,-145.97],[85.46,-67.17],[17.9,-71.87],[5.98,-72.97],[7.4,-83.21],
    [2.26,-158.42],[3.45,-167.12],[12.26,-167.88],[54.79,-196.72],[8.63,-109.32],[11.24,-59.28],[5.61,-62.84],[4.74,-71.97],
    [19.98,-65.35],[21.06,-64.77],[16.45,-175.44],[15.67,-178.79],[24.22,-183.98],[9.94,-182.46],[98.05,-159.56],[32.64,-202.67],
    [35.94,-206.43],[104.65,-159.43],[59.98,-201.04],[66.75,-198.72],[58.9,-207.81],[24.29,-191.35],[17.14,-196.64],[23.22,-205.86],
    [77.12,-175.37],[-0.55,-103.81],[-4.69,-109.04],[0.17,-87.11],[3.17,-96.36],[64.04,-213.29],[68.06,-212.36],[71.48,-203.97],
    [35.12,-43.5],[25.75,-42],[80.37,-173.74],[-14.09,-95.42],[-0.77,-101.31],[-12.49,-95.14],[108.75,-167.03],[116.69,-167.84],
    [34.53,-214.9],[100.54,-59.67],[115.99,-178.68],[117.38,-168.55],[-3.27,-57.84],[47.15,-220.07],[42.18,-226.86],[15.16,-38.36],
    [127.82,-168.88],[130.71,-166.72],[90.86,-178.02],[-7.01,-58.84],[-7.54,-68.45],[-3.07,-73.06],[92.68,-185.9],[-6.17,-80.88],
    [-3.67,-85.91],[-15,-51.25],[-13.64,-54.92],[47.17,-220.06],[51.18,-221.74],[92.67,-185.92],[94.29,-196.86],[97.4,-199.28],
    [108.08,-196.31],[138.48,-168.1],[142.99,-157.83],[122.41,-183.83],[128.14,-181.73],[120.32,-190.76],[111.68,-202.09],[123.92,-196.33],
    [76.15,-217.42],[-18.06,-93.27],[108.42,-210.93],[110.02,-213.84],[76.32,-224.71],[87.95,-224.97],[-13.59,-32.73],[-18.66,-39.07],
    [-15.3,-51.03],[-12.38,-32.41],[68.08,-229.21],[74.4,-227.54],[14.38,-29.45],[-27.48,-84.39],[-19.12,-90.03],[-14.78,-80.16],
    [55.65,-232.38],[133.37,-207.26],[138.36,-201.68],[66.49,-231.3],[13.68,-28.82],[3.94,-29.13],[18.11,-14.43],[79.98,-236.14],
    [89.46,-235.61],[91.04,-230.28],[131.81,-183.12],[-21.68,-64.38],[-18.43,-71.91],[66.72,-240.59],[73.44,-244.49],[77.15,-243.25],
    [4.94,-14.48],[0.96,-17.45],[-0.19,-22.86],[7.95,-0.95],[4.7,-4.34],[120.27,-214.35],[122.63,-218.53],[131.23,-219.75],
    [-4.88,-3.17],[-9.98,-11.53],[-9.97,-11.59],[-7.45,1.81],[8.11,1.26],[17.8,8.7],[144.18,-215.75],[-30.99,-62.15],
    [-32.9,-74.65],[-27.7,-77.86],[-18.9,-73.59],[-26.67,-50.32],[-32.65,-60.19],[-20.93,-4.39],[91.59,-239.32],[103.87,-240.22],
    [105.34,-237.76],[89.58,-246.1],[145.87,-221.96],[-39.76,-58.76],[-40.47,-59.15],[-45.31,-70.84],[-39.17,-76.37],[-9.85,-26.15],
    [134.62,-227.86],[139.65,-229.43],[-13.96,-18.41],[118.35,-227.64],[118.92,-229.5],[127.98,-232.74],[157.13,-231.99],[159.25,-232.91],
    [-33.5,5.94],[-33.53,5.67],[-32.38,2.77],[-21.49,-4.54],[115.13,-236.48],[120.37,-245.08],[124.72,-246.01],[128.6,-241.91],
    [141.39,-242.21],[142.95,-241.09],[143.81,-237.14],[-26.92,-15.4],[-22.79,-19.27],[-61,-89.84],[-55.31,-93.16],[-40.87,-82.9],
    [104.33,-243.94],[112.74,-250.17],[-48.77,-84.67],[-50.91,-91.49],[-54.58,-56.55],[-57.21,-69.32],[-54.34,-72.51],[-54.95,-77.15],
    [151.12,-247.46],[158.61,-245.1],[-37.73,-10.35],[-29.17,-15.6],[-22.9,-27.13],[126.63,-251.2],[-39.19,-10.64],[-46.01,-19.85],
    [-37.33,-27.77],[-71.47,-72.39],[-69.69,-79.75],[136.66,-256.1],[137.46,-255.53],[165.25,-249.84],[166.09,-249.69],[-61.37,-83.14],
    [135.91,-260.49],[-48.19,0.07],[-48.45,-3.5],[150.24,-256.98],[151.52,-258.77],[159.94,-259.17],[-67.18,-68.57],[-54.6,-56.52],
    [-52.78,6.26],[-51.68,-19.39],[-50.94,-20.06],[174.62,-262.17],[174.14,-254.67],[-56.01,6.8],[-61.52,3.2],[-62.94,-6.36],
    [182.23,-266.14],[-63.18,-6.51],[-70.68,7.35],[-81.45,15.21],[-79.03,4.83],[-77.65,4.35],[-73.93,-3.98],[-93.84,7.65],
    [-84.65,2.57],[-88.46,-5.15],[-99.56,4.76],
  ],
  [
    [1,2],[1,11],[2,3],[3,4],[5,6],[6,7],[8,9],[8,10],
    [10,16],[11,12],[11,25],[13,14],[13,42],[14,15],[15,21],[16,17],
    [17,18],[17,23],[18,19],[18,26],[20,47],[21,22],[22,29],[23,27],
    [24,33],[25,31],[26,28],[27,28],[29,30],[30,37],[31,32],[32,59],
    [33,34],[33,46],[34,64],[35,40],[37,38],[38,68],[39,40],[39,41],
    [39,55],[40,45],[42,43],[42,48],[43,44],[43,52],[45,46],[46,63],
    [48,58],[49,50],[50,51],[51,69],[52,58],[53,55],[54,61],[55,76],
    [58,84],[59,60],[60,84],[61,62],[62,63],[64,66],[65,66],[65,89],
    [66,72],[67,106],[69,73],[70,71],[71,83],[72,77],[74,75],[74,94],
    [77,78],[77,88],[78,79],[79,107],[80,81],[81,82],[82,90],[83,98],
    [84,105],[85,86],[85,88],[86,87],[86,124],[87,133],[90,91],[91,92],
    [91,93],[92,101],[94,97],[95,96],[95,103],[96,120],[97,118],[98,99],
    [98,100],[99,111],[100,109],[101,102],[104,114],[105,106],[107,108],[107,136],
    [108,116],[109,110],[110,111],[110,152],[112,113],[114,130],[115,153],[116,117],
    [117,136],[118,119],[120,125],[122,123],[122,147],[123,128],[124,131],[125,126],
    [127,164],[128,129],[128,148],[129,145],[130,134],[131,132],[131,138],[132,133],
    [132,180],[133,135],[135,136],[135,167],[137,138],[138,179],[139,140],[140,168],
    [141,142],[142,143],[143,144],[144,150],[147,148],[147,149],[148,178],[149,151],
    [150,154],[152,156],[153,166],[154,155],[155,189],[156,157],[156,163],[157,177],
    [158,159],[158,252],[159,160],[160,203],[161,215],[162,163],[163,175],[165,166],
    [165,201],[166,167],[167,202],[168,171],[169,170],[171,181],[172,173],[173,186],
    [175,176],[175,183],[176,177],[176,206],[179,180],[179,199],[181,182],[182,183],
    [184,185],[184,188],[185,186],[185,194],[186,215],[187,188],[188,192],[189,190],
    [190,191],[190,219],[191,216],[192,193],[192,195],[193,205],[194,218],[196,197],
    [198,210],[199,200],[200,201],[200,214],[201,202],[203,204],[204,211],[206,207],
    [206,209],[207,240],[208,228],[210,217],[212,213],[212,244],[213,214],[213,246],
    [214,239],[215,218],[216,217],[216,221],[217,234],[218,236],[220,221],[220,228],
    [221,231],[222,234],[223,249],[225,226],[225,265],[226,227],[226,250],[227,235],
    [228,229],[229,230],[229,241],[230,231],[230,253],[231,232],[232,260],[233,234],
    [233,248],[235,236],[236,252],[237,238],[237,263],[238,243],[239,242],[240,241],
    [242,243],[242,247],[244,245],[245,246],[245,270],[246,247],[247,263],[248,249],
    [248,267],[249,261],[250,251],[251,256],[253,259],[254,255],[254,266],[255,256],
    [255,274],[257,258],[257,270],[258,263],[259,264],[260,267],[261,269],[262,276],
    [265,266],[265,272],[268,269],[272,277],[275,276],[275,280],[277,278],[278,279],
    [278,282],[281,286],[282,285],[283,284],[284,288],[285,286],[287,288],[287,290],
    [288,289],
  ],
];
