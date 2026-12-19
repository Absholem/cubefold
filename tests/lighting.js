// Reproducible test swatches only. No user photos or learned constants here.
import {range,solved,apply,parse,check} from '../dist/cube.js';
import {sample} from '../dist/scan.js';
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const ordinary=[[235,238,230],[206,41,32],[40,183,88],[248,226,23],[241,107,26],[24,91,201]];
const bright=[[229,233,235],[204,61,32],[134,210,53],[218,234,29],[244,105,26],[25,115,226]];
const pink=[[245,244,235],[235,57,141],[80,192,44],[238,233,26],[243,105,31],[22,90,216]];
const deep=[[220,218,224],[195,46,28],[26,152,102],[238,219,32],[234,87,29],[32,68,182]];
const cases=[
 ['daylight',ordinary,[1,1,1]],['warm',ordinary,[1.08,.95,.72]],
 ['cool',bright,[.79,.97,1.09]],['lime green',bright,[1.06,.93,.78]],
 ['pink',pink,[.85,1,.99]],['mixed',deep,[1,1,1]],['sunlight',bright,[1.1,1.02,.92]]
];
let seed=1007;
const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const unit=[[0,0],[1,0],[1,1],[0,1]],sequence=[2,1,5,4,0,3];
const clip=v=>Math.round(Math.max(0,Math.min(255,v)));
function fixture(config,trial,save){
 const [title,palette,base]=config;
 const s=apply(solved,trial===0?parse("2U 2R F2 2D B2"):range(62).map(()=>Math.floor(rand()*36)));
 const w=150,h=150,samples=[],expected=[],refs=[],initial=[];
 for(const f of sequence){
  const face=s.slice(f*25,25*f+25);
  expected[f]=face;
  const rgba=new Uint8ClampedArray(w*h*4),t=title==='mixed' ? .23 : .10;
  const gains=base.map(v=>v*(1+t*(2*rand()-1)));
  const exposure=(title==='sunlight'?1.22:.73)+rand()*.31;
  const dx=(rand()-.5)*.54,dy=(rand()-.5)*.45;
  for(let i=0;i<25;i++){
   const r=i%5,c=(i-r)/5,slope=(r-2)*dx/4+(c-2)*dy/4;
   const color=palette[face[i]],light=exposure*(1+slope+.12*(rand()-.5)),haze=rand()*14;
   const glare=rand()<(title==='daylight'?0:title==='sunlight' ? .16 : .08),noise=gains.map(x=>x*(.97+rand()*.06));
   for(let y=0;y<30;y++)for(let x=0;x<30;x++){
    const j=((30*c+y)*w+30*r+x)*4;
    const border=x<2||x>=28||y<2||y>=28;
    const shine=glare&&Math.hypot(x-11,y-13)<5.8 ? .79 : 0;
    for(let k=0;k<3;k++)rgba[j+k]=border?14:clip((color[k]*light*noise[k]+haze+rand()*6-3)*(1-shine)+252*shine);
    rgba[j+3]=255;
   }
  }
  const reading=sample(rgba,w,h,unit,refs);refs[f]=reading.samples[12];
  samples[f]=reading.samples;initial[f]=reading.grid.slice();initial[f][12]=f;
  if(save){
   const W=500,ppm=Buffer.alloc(W*W*3,103);
   for(let y=0;y<360;y++)for(let x=0;x<360;x++){
    const j=4*(Math.floor(y/2.4)*w+Math.floor(x/2.4)),o=3*((y+70)*W+x+70);
    for(let k=0;k<3;k++)ppm[o+k]=rgba[j+k];
   }
   writeFileSync(save+'/scene-'+f+'.ppm',Buffer.concat([Buffer.from('P6\n500 500\n255\n'),ppm]));
  }
 }
 return {expected,initial,samples};
}
export function errors(pred,expected){
 const miss=[0,0,0];pred.flat().forEach((x,i)=>{
  const y=expected[Math.floor(i/25)][i%25];
  if(x===y)return;miss[0]++;
  if((x===2&&y===3)||(x===3&&y===2))miss[1]++;
  if((x===1&&y===4)||(x===4&&y===1))miss[2]++;
 });return miss;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {recognize,suggestColors}=await import('../dist/balance.js');
 const N=Number(process.argv[2]||8),old=!recognize;
 const total=[0,0,0];let pass=0,unchecked=0,extra=0,flagged=0,raw=0;
 for(const config of cases){
  let bad=0,ok=0;
  for(let k=0;k<N;k++){
   const {expected,initial,samples}=fixture(config,k,config[0]==='lime green'&&k===1?process.argv[3]:null);
   const outcome=old?{}:recognize(initial,samples);
   const result=outcome.faces||initial;
   raw+=errors(initial,expected)[0];
   const count=errors(result,expected);
   count.forEach((c,i)=>total[i]+=c);
   bad+=count[0];if(!count[0]){pass++;ok++}
   if(count[0]&&check(result.flat()).ok)unchecked++;
   flagged+=(outcome.uncertain||[]).flat().length;
   const suggested=old?(!check(initial.flat()).ok&&suggestColors(initial,samples)):outcome.proposal;
   if(suggested&&!errors(suggested.faces,expected)[0])extra++;
  }
  console.log(config[0],{bad,exact:ok});
 }
 console.log({total:cases.length*N*150,miss:total,pass,unchecked,extra,flagged,raw});
 if(!old&&N===8){assert(total[0]<cases.length*N*2);assert(pass>cases.length*N*.75)}
}
