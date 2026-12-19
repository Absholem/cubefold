import {strict as assert} from 'node:assert';
import {solved,orbits,readPieces,rotateFace,range,apply,turns,reverse,check,parse,format} from '../dist/cube.js';
import {solve,repairOrientation} from '../dist/solver.js';
import {cycleTables,solveCenters} from '../dist/cycles.js';
let seed=717;
function rng(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)}
const ids=range(150);
assert.equal(new Set(orbits.flat(2)).size,144);
turns.forEach(({perm},m)=>{
 assert.equal(new Set(perm).size,150);
 assert.deepEqual(apply(ids,[m,...reverse([m])]),ids);
 assert.deepEqual(apply(ids,[m,m,m,m]),ids);
});
cycleTables().forEach((table,g)=>table.forEach((ms,key)=>{
 const a=Math.floor(key/576),b=Math.floor(key/24)%24,c=key%24,ps=orbits[g+2],t=ids.slice();
 [a,b,c].forEach((x,i)=>ps[x].forEach((v,j)=>t[ps[[b,c,a][i]][j]]=v));
 assert.deepEqual(apply(ids,ms),t);
}));
for(const g of [3,4])for(let n=1;n<=4;n++){
 let s=solved.slice();const ps=orbits[g];
 for(let i=0;i<n;i++){const a=ps[i][0],b=ps[i+4][0];[s[a],s[b]]=[s[b],s[a]];}
 assert.deepEqual(apply(s,solveCenters(s,g)),solved);
}
for(const alg of ['', 'R', "2F'", "U2 D 2L' F 2B2 U", "F R' U 2B", "U 2U 2F2 2R' R'"]){
 let s=apply(solved,parse(alg));const {moves}=solve(s);assert(moves.length<=parse(alg).length);assert.deepEqual(apply(s,moves),solved);
}
const bad=solved.slice();[bad[22],bad[52]]=[bad[52],bad[22]];assert(!check(bad).ok);
let sum=0,n=Number(process.argv[2]||80);
for(let i=0;i<n;i++){
 const ms=range(1+rng(180)).map(()=>rng(i%11?36:18));
 const s=apply(solved,ms);
 assert(check(s).ok);const {moves}=solve(s);
 assert.deepEqual(apply(s,parse(format(moves))),solved);sum+=moves.length;
 if(i===1){
  const fs=range(6).map(f=>rotateFace(s.slice(25*f,25*f+25),rng(4)));
  const fixed=repairOrientation(fs);assert(check(fixed.faces.flat()).ok);
 }
}
console.log('All cycle permutations, edge cases, and '+n+' random solves passed. Mean '+(sum/n).toFixed(1)+' moves.');
