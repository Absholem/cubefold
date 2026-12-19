// Build a library of isolated three-piece cycles. Each entry is verified against
// the sticker permutation. Conjugation moves a cycle to a different triple.
import {turns,range,orbits,reverse,inv,parity,readPieces,apply,solved} from './cube.js';

export function append(path,moves){
 const a=path.slice();
 for(const m of moves){
  let i=a.length-1;
  while(i>=0&&turns[m].f%3===turns[a[i]].f%3&&Math.floor(m/3)!==Math.floor(a[i]/3))i--;
  if(i>=0&&Math.floor(m/3)===Math.floor(a[i]/3)){
   const count=(m%3+a[i]%3+2)%4;
   if(!count)a.splice(i,1);
   else a[i]=m-m%3+count-1;
  }else a.push(m);
 }
 return a;
}
const key=(a,b,c)=>(a*24+b)*24+c;
let cats;
function catalog(){
 const tables=[[],[],[]],queues=[[],[],[]],lookups=[];
 for(let g=2;g<=4;g++){
  const ix=new Int16Array(150).fill(-1);
  orbits[g].forEach((ids,i)=>ids.forEach(s=>ix[s]=i));
  lookups.push(turns.slice(0,36).map(({perm})=>orbits[g].map(([s])=>ix[perm[s]])));
 }
 function put(g,a,b,c,ms){
  const table=tables[g],prev=table[key(a,b,c)];
  if(prev&&prev.length<=ms.length)return;
  table[key(a,b,c)]=table[key(b,c,a)]=table[key(c,a,b)]=ms;
  queues[g].push([a,b,c,ms]);
 }
 const perms=turns.map(x=>x.perm),type=new Int8Array(150).fill(-1);
 const slot=new Int8Array(150);
 for(let g=0;g<3;g++)orbits[g+2].forEach((ids,j)=>ids.forEach(i=>{type[i]=g;slot[i]=j}));
 // [A, B C B⁻¹] is a 3-cycle when the supports intersect in one cubie.
 for(let a=0;a<45;a++)for(let b=0;b<45;b++)for(let c=0;c<45;c++){
  if(turns[b].f%3===turns[a].f%3||turns[b].f%3===turns[c].f%3)continue;
  const A=perms[a],B=perms[b],Bi=perms[inv(b)],C=perms[c];
  let g=-1,start=-1,len=0,ok=true;
  for(let i=0;i<150;i++){
   // Comparing the two composition orders avoids creating temporary cubes.
   const j=Bi[C[B[A[i]]]],k=A[Bi[C[B[i]]]];
   if(j===k)continue;
   if(type[i]<0||(len&&g!==type[i])||len>=6){ok=false;break}
   g=type[i];start=i;len++;
  }
  if(!ok||g<0||len!==(g?3:6)||(g!==2&&Math.max(a,b,c)>=36))continue;
  const ms=[a,b,c,inv(b),inv(a),b,inv(c),inv(b)];
  const forward=i=>{for(const m of ms)i=perms[m][i];return i};
  const i=forward(start),j=forward(i);
  if(i===start||j===start||forward(j)!==start||slot[i]===slot[j])continue;
  put(g,slot[start],slot[i],slot[j],ms);
  put(g,slot[start],slot[j],slot[i],reverse(ms));
 }
 for(let g=0;g<3;g++){
  const q=queues[g],t=tables[g];
  for(let i=0;i<q.length;i++){
   const [a,b,c,seq]=q[i];
   if(t[key(a,b,c)]!==seq)continue;
   for(let m=0;m<36;m++){
    const p=lookups[g][m],x=p[a],y=p[b],z=p[c];
    const old=t[key(x,y,z)];
    if(old&&old.length<=seq.length+2)continue;
    put(g,x,y,z,[inv(m),...seq,m]);
   }
  }
  if(t.filter(Boolean).length!==24*23*22)throw Error('Missing a cycle.');
 }
 return tables;
}
export const cycleTables=()=>cats??=catalog();
const countWrong=(p,target)=>p.reduce((s,x,i)=>s+(x!==target[i]),0);
const unique=range(24),repeated=unique.map(i=>Math.floor(i/4));
// The minimum number of 3-cycles for an even permutation is
// (size - number of odd-length permutation cycles) / 2.
function need(p){
 let mask=0,cost=0;
 for(let i=0;i<24;i++){
  if(mask&(1<<i))continue;
  let j=i,k=0;
  do{mask|=1<<j;j=p[j];k++}while(j!==i);
  cost+=k>>1;
 }
 return cost;
}
function signature(p){return String.fromCharCode(...p)}
function reduce(group,p){
 const wings=group===0,goal=wings?unique:repeated,table=cycleTables()[group];
 const start=countWrong(p,goal);
 if(!start)return [];
 let beam=[{p,path:[],left:start,steps:wings?need(p):0}],best;
 for(let iter=0;iter<=24&&beam.length;iter++){
  const children=new Map();
  for(const h of beam){
   const P=h.p,wrong=unique.filter(i=>P[i]!==goal[i]);
   if(best&&h.path.length+Math.ceil(h.left/3)*5>=best.length)continue;
   const offer=(a,b,c)=>{
    if(a===b||b===c||c===a)return;
    const x=P[a],y=P[b],z=P[c];
    const delta=(z===goal[a])+(x===goal[b])+(y===goal[c])-
                (x===goal[a])-(y===goal[b])-(z===goal[c]);
    if(delta<1)return;
    const left=h.left-delta;
    const q=P.slice();q[b]=x;q[c]=y;q[a]=z;
    const steps=wings?need(q):0;
    if(wings&&steps>=h.steps)return;
    const path=append(h.path,table[key(a,b,c)]);
    if(!left){
     if(!best||path.length<best.length)best=path;
     return;
    }
    const tag=signature(q),prior=children.get(tag);
    if(prior&&prior.path.length<=path.length)return;
    const cost=path.length+(wings?steps*10+left*0.3:left*3.85+Math.ceil(left/3)*0.7);
    children.set(tag,{p:q,path,steps,left,cost});
   };
   for(const a of wrong)for(const b of wrong){
    if(P[a]!==goal[b])continue;
    if(P[b]===goal[a]){
     // Join two transpositions, or use an identical center as a spare.
     if(!wings){
      for(let c=0;c<24;c++)if(goal[c]===goal[a])offer(a,b,c);
     }
     if(h.left>2){
      for(const c of wrong)if(goal[c]!==goal[a]&&goal[c]!==goal[b])offer(a,b,c);
     }
    }else{
     for(const c of wrong)if(goal[c]===P[b])offer(a,b,c);
    }
   }
  }
  beam=[...children.values()].sort((a,b)=>a.cost-b.cost).slice(0,wings?20:24);
 }
 if(!best)throw Error('The '+(wings?'outer edges':'centers')+' could not be placed.');
 return best;
}
export function pairWings(s){
 let p=readPieces(s,2).p;
 let parityMove=[];
 if(parity(p)){
  let cost=Infinity;
  for(let m=18;m<36;m++){
   if(m%3===1)continue;
   const q=apply(s,[m]),w=readPieces(q,2).p;
   let dev=0;
   for(let g=3;g<=4;g++)for(const [j] of orbits[g])dev+=q[j]!==solved[j];
   let v=need(w)*10+dev*3.9+countWrong(w,unique)*0.4;
   if(v<cost){cost=v;parityMove=[m];p=w}
  }
 }
 if(!countWrong(p,unique))return parityMove;
 return append(parityMove,reduce(0,p));
}
export function solveCenters(s,g){
 const p=orbits[g].map(([i])=>s[i]);
 if(!countWrong(p,repeated))return [];
 return reduce(g-2,p);
}
