// Deterministic camera fixtures with uneven lighting, dark borders, and slight tilt.
import {apply,parse,solved,range,check} from '../dist/cube.js';
import {sample,projection} from '../dist/scan.js';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const s=apply(solved,parse("U 2R' F2 L 2U D'")),w=600,h=760;
const colors=[[231,226,224],[225,25,46],[21,186,86],[243,220,17],[255,112,16],[24,95,213]];
const centers=[],faces=[];
const q=[[.14,.5-.36*w/h],[.86,.5-.36*w/h],[.86,.5+.36*w/h],[.14,.5+.36*w/h]];
for(const f of [2,1,5,4,0,3]){
 const grid=s.slice(25*f,25*f+25),rgb=Buffer.alloc(w*h*3),rgba=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let u=(x-84+Math.sin(y/171)*3)/86.4,v=(y-164+(x-274)*.034)/86.4;
  const outside=u<0||u>=5||v<0||v>=5;
  const border=Math.abs(u-Math.round(u))<.06||Math.abs(v-Math.round(v))<.06;
  const color=outside?[132,147,169]:border?[13,18,23]:colors[grid[Math.floor(v)*5+Math.floor(u)]];
  const shade=.65+.35*x/w+.13*Math.sin(y/190);
  const i=y*w+x;
  for(let z=0;z<3;z++)rgba[4*i+z]=rgb[3*i+z]=Math.min(255,Math.max(0,Math.floor(color[z]*shade+Math.sin(i*z*8)*3)));
  rgba[4*i+3]=255;
 }
 if(process.argv[2])writeFileSync(process.argv[2]+'/face'+f+'.ppm',Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),rgb]));
 const r=sample(rgba,w,h,q,centers);
 centers[f]=r.samples[12];faces[f]=r.grid;assert.deepEqual(r.grid,grid);
}
assert(check(faces.flat()).ok);
const corners=[[.03,.01],[.82,.12],[.91,.95],[.22,.89]];
const p=projection(corners);[[0,0],[1,0],[1,1],[0,1]].forEach(([x,y],i)=>p(x,y).forEach((n,j)=>assert(Math.abs(n-corners[i][j])<1e-5)));
console.log('All 150 camera samples classified correctly and perspective mapping confirmed.');

const {suggestColors}=await import('../dist/balance.js');
const measured=faces.map(a=>a.map(i=>colors[i]));
const warm=faces.map(a=>a.slice());
const camera=measured.map(a=>a.slice());
const ix=warm[2].findIndex(c=>c===1);
assert(ix>=0&&ix!==12);
warm[2][ix]=4;
camera[2][ix]=[219,62,23];
const proposal=suggestColors(warm,camera);
assert(proposal);assert.deepEqual(proposal.faces,faces);
camera[2][ix]=null;
assert.equal(suggestColors(warm,camera),null);
console.log('Correctly suggested a red/orange repair. An explicit manual override was honored.');
