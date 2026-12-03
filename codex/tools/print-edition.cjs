'use strict';
// Grade a source directory of individual plates for display. Keep the originals separate.
// Requirements: Node.js and ImageMagick 7. Run the same command with --check to audit the export.
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path');
const ids=Object.keys(require('../prototype/battle.js').cards);
const [src,dst]=process.argv.slice(2);
if(!src||!dst||path.resolve(src)===path.resolve(dst))throw Error('Usage: node print-edition.cjs ORIGINALS OUTPUT | --check OUTPUT');
const run=(args,input)=>execFileSync('magick',args,{input,maxBuffer:96*1024*1024});
const pixels=name=>run([name,'-background','white','-alpha','remove','-alpha','off','-colorspace','sRGB','-depth','8','rgb:-']);
const targetMean=126,targetDev=40;
const clamp=v=>Math.max(44,Math.min(209,v));
const lum=(r,g,b)=>(54*r+183*g+19*b+128)>>8;
function analyze(raw){
 const hist=new Float64Array(256),n=raw.length/3;let sum=0,ss=0,rg=0,gb=0;
 for(let p=0;p<raw.length;p+=3){const [r,g,b]=[raw[p],raw[p+1],raw[p+2]],v=lum(r,g,b);hist[v]++;sum+=v;ss+=v*v;rg+=r-g;gb+=g-b;}
 return {hist,n,mean:sum/n,sd:Math.sqrt(ss/n-(sum/n)**2),rg:rg/n,gb:gb/n};
}
function grade(raw,a){
 const {hist,n,mean}=a;
 function fit(k){
  let lo=-4096,hi=4096,sum=0,ss=0;
  for(let j=0;j<27;j++){const mid=(hi+lo)/2;sum=0;for(let i=0;i<256;i++)sum+=hist[i]*clamp(mid+k*(i-mean));if(sum<n*targetMean)lo=mid;else hi=mid;}
  const c=(lo+hi)/2;sum=0;for(let i=0;i<256;i++){const v=clamp(c+k*(i-mean));ss+=hist[i]*v*v;sum+=hist[i]*v;}
  return {c,k,sd:Math.sqrt(ss/n-(sum/n)**2)};
 }
 let lo=.02,hi=15;
 for(let j=0;j<24;j++){const mid=(lo+hi)/2;if(fit(mid).sd<targetDev)lo=mid;else hi=mid;}
 const {c,k}=fit((lo+hi)/2);const lut=Array.from({length:256},(_,i)=>Math.round(clamp(c+k*(i-mean))));
 for(let p=0;p<raw.length;p+=3){const y=lut[lum(raw[p],raw[p+1],raw[p+2])];raw[p]=y+2;raw[p+1]=y;raw[p+2]=y-4;}
 return raw;
}
fs.mkdirSync(dst,{recursive:true});const report=[];
for(const id of ids){
 const out=path.join(dst,id+'.webp');
 if(src!=='--check'){
  const infile=path.join(src,id+'.webp'),raw=pixels(infile),size=run(['identify','-format','%wx%h',infile]).toString();
  run(['-size',size,'-depth','8','rgb:-','-strip','-define','webp:use-sharp-yuv=true','-define','webp:method=5','-quality','91',out],grade(raw,analyze(raw)));
 }
 const {mean,sd,rg,gb}=analyze(pixels(out));report.push([id,mean,sd,rg,gb]);
 if(Math.abs(mean-targetMean)>1.6||Math.abs(sd-targetDev)>1.5||Math.abs(rg-2)>1.5||Math.abs(gb-4)>1.5)throw Error(id+' failed print check '+[mean,sd,rg,gb].map(x=>x.toFixed(2)).join(' '));
}
const range=n=>[Math.min(...report.map(r=>r[n])).toFixed(2),Math.max(...report.map(r=>r[n])).toFixed(2)];
console.log(JSON.stringify({plates:report.length,mean:range(1),standardDeviation:range(2),rMinusG:range(3),gMinusB:range(4)}));
