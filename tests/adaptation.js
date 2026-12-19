import {apply,parse,range,solved,rotateFace,check} from '../dist/cube.js';
import {recognize,suggestColors} from '../dist/balance.js';
import {repairOrientation} from '../dist/solver.js';
import assert from 'node:assert/strict';
const order=[2,1,5,4,0,3];
const colors=[[226,228,221],[192,62,38],[130,192,58],[216,223,39],[245,105,32],[42,89,214]];
const light=[[1,.88,.80],[.78,.90,1.02],[.93,.84,.69],[.91,1,.96],[.86,.9,1],[1,.94,.93]];
const project=(c,f,i)=>colors[c].map((x,j)=>Math.round(x*light[f][j]*(.78+.2*(i%4)/3)));
const truth=s=>range(6).map(i=>s.slice(i*25,i*25+25));
const blank=()=>Array(6).fill(null);
const scan=(target,order,manual=-1)=>{
 let faces=blank(),samples=blank();
 for(const f of order){
  faces[f]=manual===f?target[f]:Array(25).fill(f);
  samples[f]=manual===f?null:target[f].map((c,i)=>project(c,f,i));
  faces=recognize(faces,samples).faces;
  assert(faces[f].every(c=>c>=0&&c<6));assert.equal(faces[f][12],f);
 }
 return {faces,samples};
};
const target=truth(apply(solved,parse("R 2R U' D2 2L' B U 2F R 2D2 2B' 2R U2")));
for(const t of [target,truth(solved)])for(const seq of [order,order.slice().reverse()]){
 assert.deepEqual(scan(t,seq).faces,t);
}
assert.deepEqual(scan(target,order,2).faces,target);
const {samples}=scan(target,order);
const before=structuredClone(samples);
const locks=range(6).map(()=>Array(25).fill(false));
const altered=structuredClone(target);
altered[2][5]=(altered[2][5]+1)%6;locks[2][5]=true;
const res=recognize(altered,samples,locks);
assert.equal(res.faces[2][5],altered[2][5]);
assert(!res.uncertain[2].includes(5));
assert.equal(suggestColors(altered,samples,locks)?.faces?.[2][5]??altered[2][5],altered[2][5]);
assert.deepEqual(samples,before);
const inverted=structuredClone(samples);inverted[4]=rotateFace(inverted[4]);
const rotated=recognize(target,inverted);
assert(!check(rotated.faces.flat()).ok);
assert.deepEqual(repairOrientation(rotated.faces).faces,target);
const dim=structuredClone(samples);dim[4][6]=[1,2,3,0];
const obscure=recognize(target,dim);
assert(obscure.uncertain[4].includes(6));
assert.deepEqual(recognize(target,blank()).faces,target);
console.log('Scan order, solid faces, mixed entry, correction locks, orientation and dim-patch checks passed.');
