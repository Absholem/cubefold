import {range} from './cube.js';

import {previewColors} from './lighting.js';

// Project from unit square to four corners, including perspective foreshortening.
export function projection([[x0,y0],[x1,y1],[x2,y2],[x3,y3]]){
 const dx=x0-x1+x2-x3,dy=y0-y1+y2-y3,a=x1-x2,b=x3-x2,c=y1-y2,d=y3-y2;
 const det=a*d-b*c;
 const g=(dx*d-dy*b)/det,k=(a*dy-c*dx)/det;
 return (u,v)=>[
  ((x1-x0+x1*g)*u+(x3-x0+x3*k)*v+x0)/(g*u+k*v+1),
  ((y1-y0+y1*g)*u+(y3-y0+y3*k)*v+y0)/(g*u+k*v+1)
 ];
}
function valid(q){
 for(let i=0;i<4;i++){
  const [a,b]=q[i],[c,d]=q[(i+1)%4],[x,y]=q[(i+2)%4];
  if((c-a)*(y-d)-(d-b)*(x-c)<.008)return false;
 }
 return true;
}
function median(xs){return xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]}
const clamp=x=>Math.max(0,Math.min(1,x));
// Estimate sticker paint from the interior. Reflections lift all three channels
// toward white. Plastic seams are darker than almost all of the sticker.
function summarize(pixels){
 const levels=pixels.map(x=>x.v).sort((a,b)=>a-b);
 const normal=levels[Math.floor(levels.length*.66)];
 let good=pixels.filter(x=>x.v>=normal*.43&&x.v>=10);
 if(good.length<10)return [0,0,0,0];
 const spread=good.map(x=>x.s).sort((a,b)=>a-b);
 const colorful=spread[Math.floor(.74*spread.length)];
 if(colorful>.33)good=good.filter(x=>x.s>colorful*.55);
 const channels=[0,1,2];
 const typical=channels.map(k=>median(good.map(x=>x.rgb[k]/x.v)));
 const errors=good.map(x=>Math.max(...channels.map(k=>Math.abs(x.rgb[k]/x.v-typical[k]))));
 const dev=median(errors.slice());
 const value=median(good.map(x=>x.v));
 const avg=[0,0,0];let weight=0;
 good.forEach((x,i)=>{
  const w=1/(1+(errors[i]/Math.max(.05,dev*2))**2+((x.v-value)/(.26*value))**2);
  for(const k of channels)avg[k]+=w*x.rgb[k];
  weight+=w;
 });
 const quality=clamp(weight/pixels.length*2.5)*clamp((value-14)/44)*clamp(1.2-dev*4);
 return [...avg.map(x=>Math.round(x/weight)),Number(quality.toFixed(2))];
}
export function sample(data,width,height,corners,refs=[],face=-1){
 const project=projection(corners);
 const samples=range(25).map(i=>{
  const pixels=[];
  for(let a=-7;a<=7;a++)for(let j=-7;j<=7;j++){
   const [x,y]=project((i%5+.5+a*.041)/5,(Math.floor(i/5)+.5+j*.041)/5);
   const index=(Math.min(height-1,Math.max(0,Math.floor(y*height)))*width+Math.min(width-1,Math.max(0,Math.floor(x*width))))*4;
   const rgb=[data[index],data[index+1],data[index+2]],v=Math.max(...rgb);
   pixels.push({rgb,v,s:v?(v-Math.min(...rgb))/v:0});
  }
  return summarize(pixels);
 });
 return {samples,...previewColors(samples,refs,face)};
}
export function photoCanvas(image,live=false){
 const w=image.videoWidth||image.naturalWidth||image.width,h=image.videoHeight||image.naturalHeight||image.height;
 if(!w||!h)throw Error('The image is not ready yet.');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 const sw=live?Math.min(w,h):w,sh=live?sw:h,scale=Math.min(1,1650/Math.max(sw,sh));
 canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
 ctx.drawImage(image,(w-sw)/2,(h-sh)/2,sw,sh,0,0,canvas.width,canvas.height);
 return canvas;
}
export async function loadPhoto(file){
 const url=URL.createObjectURL(file),img=new Image();
 try{
  await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src=url});
  return photoCanvas(img);
 }finally{URL.revokeObjectURL(url)}
}
export class Crop{
 constructor(el,source,live){
  this.el=el;this.source=source;
  const w=source.width,h=source.height,l=Math.min(w,h)*(live?.8:.72),x=l/w/2,y=l/h/2;
  this.q=[[.5-x,.5-y],[.5+x,.5-y],[.5+x,.5+y],[.5-x,.5+y]];
  el.style.aspectRatio=w+'/'+h;
  el.style.maxWidth='min(100%, '+Math.round(44*w/h)+'dvh)';
  let hold=null;
  const coords=e=>{const r=el.getBoundingClientRect();return [(e.clientX-r.x)/r.width,(e.clientY-r.y)/r.height]};
  el.onpointerdown=e=>{
   const a=coords(e),dx=el.clientWidth,dy=el.clientHeight;
   const ds=this.q.map(([x,y])=>Math.hypot((x-a[0])*dx,(y-a[1])*dy));
   const min=Math.min(...ds);
   el.setPointerCapture(e.pointerId);
   hold={idx:min<43?ds.indexOf(min):-1,start:a,q:this.q.slice()};
  };
  el.onpointermove=e=>{
   if(!hold||!el.hasPointerCapture(e.pointerId))return;
   const a=coords(e),limit=x=>Math.max(0,Math.min(1,x));
   const dx=a[0]-hold.start[0],dy=a[1]-hold.start[1];
   const next=hold.q.map(([x,y],i)=>i===hold.idx||hold.idx<0?[limit(x+dx),limit(y+dy)]:[x,y]);
   if(valid(next)){this.q=next;this.draw()}
  };
  el.onlostpointercapture=()=>{hold=null};
  this.obs=new ResizeObserver(()=>this.draw());this.obs.observe(el);this.draw();
 }
 destroy(){this.obs.disconnect();this.el.onpointerdown=this.el.onpointermove=this.el.onlostpointercapture=null}
 draw(){
  const el=this.el,dpr=Math.min(2,window.devicePixelRatio||1),w=el.clientWidth,h=el.clientHeight;
  if(!w||!h)return;
  el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);
  const ctx=el.getContext('2d');ctx.scale(dpr,dpr);ctx.drawImage(this.source,0,0,w,h);
  const q=this.q.map(([x,y])=>[x*w,y*h]),f=projection(q);
  ctx.beginPath();ctx.rect(0,0,w,h);ctx.moveTo(...q[0]);q.forEach(p=>ctx.lineTo(...p));ctx.closePath();
  ctx.fillStyle='#02061280';ctx.fill('evenodd');
  ctx.shadowBlur=3;ctx.shadowColor='#101219';
  ctx.beginPath();
  for(let i=1;i<5;i++){
   ctx.moveTo(...f(0,i/5));ctx.lineTo(...f(1,i/5));
   ctx.moveTo(...f(i/5,0));ctx.lineTo(...f(i/5,1));
  }
  ctx.strokeStyle='#ffffffd9';ctx.lineWidth=1.3;ctx.stroke();
  ctx.strokeStyle='#bcfa63';ctx.lineWidth=2.5;
  ctx.beginPath();ctx.moveTo(...q[0]);q.forEach(p=>ctx.lineTo(...p));ctx.closePath();ctx.stroke();
  q.forEach(p=>{ctx.beginPath();ctx.arc(...p,9,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.stroke()});
 }
 read(refs,face){
  const c=this.source;
  return sample(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height,this.q,refs,face);
 }
}
