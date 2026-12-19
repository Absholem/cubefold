// Work in relative color and learn a separate palette for every scan.
// The seed colors matter most before we have seen all six center stickers.
import {range} from './cube.js';
export function hsv([r,g,b]){
 const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
 let h=!d?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4;
 return [(h*60+360)%360,v?d/v:0,v/255];
}
export const circular=(a,b)=>((a-b+540)%360)-180;
export const hues=[0,355,135,57,25,220];


const fallback=[[235,235,235],[220,31,46],[27,185,97],[244,224,34],[246,108,25],[34,100,216]];
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const dimensions=range(7);
const channels=[0,1,2];
const zero=()=>dimensions.map(()=>0);
const median=arr=>{
 const a=arr.slice().sort((x,y)=>x-y),i=a.length>>1;
 return a.length%2?a[i]:(a[i]+a[i-1])/2;
};
export function distance(a,b){
 let d=0;for(let k=0;k<a.length;k++)d+=(a[k]-b[k])**2;return d;
}
const lerp=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
const mag=rgb=>Math.max(rgb[0],rgb[1],rgb[2]);
const reliable=x=>x&&mag(x)>27&&(x[3]??1)>.36;

// A neutral patch reveals how much stronger one camera channel was than
// another. Do not impose gray-world balance on a nearly single-color face.
function illumination(face,f){
 const usable=face.filter(reliable);
 if(!usable.length)return {gain:[1,1,1],level:200};
 const medianV=median(usable.map(mag));
 const whites=usable.filter(p=>hsv(p)[1]<.49&&mag(p)>=medianV*.67);
 if(f===0&&reliable(face[12])&&hsv(face[12])[1]<.5)whites.push(face[12],face[12]);
 const strength=whites.length>=2 ? .93 : .58;
 const white=whites.length?channels.map(k=>median(whites.map(p=>Math.log(Math.max(p[k],10)/mag(p))))):[0,0,0];
 const mean=white.reduce((a,b)=>a+b)/3;
 const gain=white.map(c=>Math.exp(strength*clamp(mean-c,-.305,.305)));
 const level=whites.length?median(whites.map(p=>Math.max(...channels.map(k=>p[k]*gain[k])))):medianV*1.08;
 return {gain,level:Math.max(40,level)};
}
function feature(p,gain,level){
 const rgb=channels.map(k=>p[k]*gain[k]),v=Math.max(1,...rgb);
 const [h,s]=hsv(rgb),angle=h*Math.PI/180;
 // Unit hue vector stays continuous around red (359°/0°). Desaturating
 // toward white reduces hue's reliability. Brightness is a supporting cue.
 const weight=.84*clamp((s-.13)/.39,0,1);
 return [...rgb.map(x=>.61*x/v),.48*s,weight*Math.cos(angle),weight*Math.sin(angle),.18*clamp(Math.log(v/level),-1.12,.60)];
}
const seeds=fallback.map(p=>feature(p,[1,1,1],235));
export function centerWarning(rgb,f){
 const [h,s]=hsv(rgb);
 if(!reliable(rgb))return true;
 if(!f)return s>.50;
 return s<.17||Math.abs(circular(h,hues[f]))>[0,62,66,42,30,60][f];
}
export function observations(raw,labels,manual){
 const faces=range(6).map(f=>raw.slice(f*25,f*25+25));
 const light=faces.map(illumination);
 const obs=raw.map((p,i)=>{
  if(!p)return null;
  const f=Math.floor(i/25),{gain,level}=light[f];
  const center=i%25===12,locked=!!manual[i]||center;
  const q=(p[3]??1)*(center&&centerWarning(p,f) ? .1 : 1);
  return {f,center,locked,q,target:center?f:locked?labels[i]:-1,
   feat:feature(p,gain,level)};
 });
 const initial=seeds.map((p,f)=>{
  const anchor=obs[f*25+12];
  return anchor&&anchor.q>.25?lerp(p,anchor.feat,.95):p.slice();
 });
 return {obs,initial};
}
function robustMean(rows,base){
 if(!rows.length)return base.slice();
 const center=dimensions.map(k=>median(rows.map(x=>x.v[k])));
 let sum=0;const out=zero();
 for(const {v,weight} of rows){
  // Huber weighting prevents glare and bad samples from shifting a color.
  const w=weight*Math.min(1,.12/Math.sqrt(distance(center,v)+1e-6));
  for(let k=0;k<out.length;k++)out[k]+=w*v[k];
  sum+=w;
 }
 return sum?out.map(v=>v/sum):base.slice();
}
const family=[0,1,2,2,1,3];
function adjusted(x,f,offsets){
 const shift=offsets[x.f][family[f]];
 return x.feat.map((v,i)=>v-shift[i]);
}
export function costs(obs,palette,offsets){
 return obs.map(x=>x?palette.map((p,c)=>distance(p,adjusted(x,c,offsets))):null);
}
export function freshOffsets(){return range(6).map(()=>range(4).map(zero))}
export function train(obs,labels,initial,prev,offsets){
 const rows=range(6).map(()=>[]);
 obs.forEach((x,i)=>{
  if(!x||x.q<.23)return;
  const c=labels[i],v=adjusted(x,c,offsets);
  const weight=x.q*(x.locked?3:1);
  rows[c].push({v,weight});
 });
 const palette=rows.map((r,c)=>{
  const learned=robustMean(r,prev[c]);
  const prior=obs[25*c+12]?.q>.25?2.25:1.25;
  return lerp(initial[c],learned,r.length/(r.length+prior));
 });
 // Learn residual casts separately for each photo. Nearby colors share a
 // correction so a warm face cannot make its red and orange models collapse.
 const offsets2=freshOffsets();
 for(let f=0;f<6;f++){
  const local=range(6).map(()=>[]);
  for(let j=0;j<25;j++){
   const i=25*f+j,x=obs[i],c=labels[i];
   if(!x||x.q<.32||distance(x.feat,palette[c])>.22)continue;
   local[c].push({v:x.feat.map((v,k)=>v-palette[c][k]),weight:x.q});
  }
  const deltas=local.map(r=>robustMean(r,zero()));
  const present=range(6).filter(c=>local[c].length);
  for(let g=0;g<4;g++){
   const group=present.filter(c=>family[c]===g);
   if(!group.length)continue;
   const fac=group.reduce((s,c)=>s+Math.min(5,local[c].length),0);
   const damp=.83*fac/(fac+1.8);
   offsets2[f][g]=dimensions.map(k=>clamp(median(group.map(c=>deltas[c][k]))*damp,-.115,.115));
  }
 }
 return {palette,offsets:offsets2};
}

// A standalone read (before any other sides are available) uses the same
// white balance and relative feature space as the cross-face fit.
export function previewColors(samples,refs=[],f=-1){
 const {gain,level}=illumination(samples,f);
 const anchors=seeds.map((seed,i)=>{
  if(f===i&&!centerWarning(samples[12],f))return feature(samples[12],gain,level);
  if(!refs[i]||centerWarning(refs[i],i))return seed;
  return lerp(seed,feature(refs[i],[1,1,1],220),.65);
 });
 const uncertain=[];
 const grid=samples.map((rgb,i)=>{
  const x=feature(rgb,gain,level),d=anchors.map(a=>distance(a,x));
  const ranks=range(6).sort((a,b)=>d[a]-d[b]),[a,b]=ranks;
  if(rgb[3]<.45||d[a]>.21||d[b]-d[a]<.16*distance(anchors[a],anchors[b]))uncertain.push(i);
  return a;
 });
 return {grid,uncertain};
}
