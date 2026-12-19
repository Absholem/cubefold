import {solved,check,apply,range,reverse,turns,rotateFace,readPieces} from './cube.js';
import {solveCore} from './core.js';
import {append,pairWings,solveCenters} from './cycles.js';

// Meet in the middle for short scrambles. This also catches wide turns.
let backward;
function walk(s,visit){
 const states=[s,new Uint8Array(150),new Uint8Array(150),new Uint8Array(150)],path=[];
 function search(prev,depth){
  const state=states[depth];
  let h=0;
  for(let i=0;i<150;i++)h=(Math.imul(16777619,h)+state[i])|0;
  if(visit(h,path,state))return true;
  if(depth===3)return false;
  const child=states[depth+1];
  for(let m=0;m<36;m++){
   if(prev>=0&&turns[prev].f%3===turns[m].f%3&&Math.floor(prev/3)>=Math.floor(m/3))continue;
   const perm=turns[m].perm;
   for(let i=0;i<150;i++)child[perm[i]]=state[i];
   path.push(m);
   if(search(m,depth+1))return true;
   path.pop();
  }
  return false;
 }
 search(-1,0);
}
const complete=s=>s.every((v,i)=>v===solved[i]);
function quick(s){
 if(complete(s))return [];
 if(!backward){
  backward=new Map();
  walk(solved,(h,p)=>{
   const old=backward.get(h);
   if(!old||p.length<old.length)backward.set(h,p.slice());
  });
 }
 let best=null;
 walk(s,(h,p,state)=>{
  const other=backward.get(h);
  if(!other||(best&&p.length+other.length>=best.length))return;
  const tail=reverse(other);
  if(complete(apply(Array.from(state),tail)))best=p.concat(tail);
  return best&&best.length<=1;
 });
 return best;
}
export function solve(s,onProgress=()=>{}){
 const report=check(s);
 if(!report.ok)throw Error(report.errors[0]);
 onProgress('Checking short solutions');
 const short=quick(s);
 if(short)return {moves:short,stages:[{name:'Finish the cube',start:0}]};
 let moves=[],stages=[],state=s;
 const steps=[['Corners & middle edges',solveCore],['Outer edges',pairWings],
   ['Diagonal centers',a=>solveCenters(a,3)],['Side centers',a=>solveCenters(a,4)]];
 for(const [name,fn] of steps){
  onProgress(name);
  const seq=append([],fn(state));
  if(seq.length){stages.push({name,start:moves.length});moves.push(...seq);state=apply(state,seq)}
 }
 if(!complete(apply(s,moves)))throw Error('The solution did not pass the final sticker check.');
 return {moves,stages};
}
// Search only for a correction that preserves every recorded sticker.
export function repairOrientation(faces){
 const rots=faces.map(a=>range(4).map(r=>rotateFace(a,r)).filter((v,i,a)=>a.findIndex(b=>v.every((x,j)=>b[j]===x))===i));
 let best=null,cost=Infinity,trial=[],r=[];
 function dfs(f,c){
  if(c>=cost)return;
  if(f===6){
   const s=trial.flat();if(readPieces(s,0).bad.length)return;
   if(check(s).ok){cost=c;best={faces:trial.slice(),rotations:r.slice()}}
   return;
  }
  for(let i=0;i<rots[f].length;i++){
   trial[f]=rots[f][i];r[f]=i;dfs(f+1,c+Math.min(i,4-i));
  }
 }
 dfs(0,0);return best;
}
