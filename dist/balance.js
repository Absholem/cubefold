// Reconcile the learned colors with the physical inventory of a 5×5 cube.
import {check,orbits,range,face} from './cube.js';
import {observations,costs,train,freshOffsets,distance} from './lighting.js';

// Minimum-cost perfect matching between camera readings and available colors.
function match(cost){
 const n=cost.length,u=new Float64Array(n+1),v=new Float64Array(n+1),
 p=new Int32Array(n+1),via=new Int32Array(n+1);
 for(let i=1;i<=n;i++){
  p[0]=i;
  let col=0;
  const dist=new Float64Array(n+1).fill(Infinity),done=new Uint8Array(n+1);
  do{
   done[col]=1;
   const row=p[col];
   let d=Infinity,next=0;
   for(let j=1;j<=n;j++)if(!done[j]){
    const w=cost[row-1][j-1]-u[row]-v[j];
    if(w<dist[j]){dist[j]=w;via[j]=col}
    if(dist[j]<d){d=dist[j];next=j}
   }
   for(let j=0;j<=n;j++){
    if(done[j]){u[p[j]]+=d;v[j]-=d}else dist[j]-=d;
   }
   col=next;
  }while(p[col]);
  do{
   const last=via[col];p[col]=p[last];col=last;
  }while(col);
 }
 const a=[];for(let j=1;j<=n;j++)a[p[j]-1]=j-1;
 return a;
}
const indices=range(6);
const argmin=a=>a.indexOf(Math.min(...a));
const unpack=(s,faces)=>indices.map(f=>faces[f]?s.slice(f*25,25*f+25):null);
const nearest=(obs,base,cost)=>base.map((c,i)=>obs[i]&&!obs[i].locked?argmin(cost[i]):c);

// Four of each color on corners, middle edges, and each ring of centers.
// Each outer-edge color occurs eight times. Eliminate manual entries first.
function balanced(obs,base,cost){
 const out=base.slice();
 for(const orbit of orbits){
  const ids=orbit.flat(),n=ids.length/6,pending=[],slots=[];
  const left=Array(6).fill(n);
  for(const i of ids)if(obs[i]&&!obs[i].locked)pending.push(i);else left[base[i]]--;
  if(left.some(x=>x<0))return null;
  if(!pending.length)continue;
  left.forEach((count,f)=>slots.push(...Array(count).fill(f)));
  const matrix=pending.map(i=>slots.map(f=>cost[i][f]));
  match(matrix).forEach((col,row)=>out[pending[row]]=slots[col]);
 }
 return out;
}

// If a close color call duplicates an edge or reverses a corner, compare
// complete physical pieces. Only edges and corners have multiple stickers.
// Never use an expensive or impossible reassignment to manufacture a solve.
function pieceFit(obs,base,cost,counts){
 const out=counts.slice();
 for(let g=0;g<3;g++){
  const items=orbits[g];
  const choices=items.map(ids=>items.map(home=>{
   const options=range(g===2?1:ids.length).map(r=>{
    const colors=ids.map((_,j)=>face(home[(j+r)%home.length]));
    let loss=0;
    for(let j=0;j<ids.length;j++){
     const i=ids[j],c=colors[j];
     if(!obs[i]||obs[i].locked){
      if(base[i]!==c)loss+=1e4;
     }else loss+=cost[i][c];
    }
    return {loss,colors};
   });
   return options.reduce((a,b)=>a.loss<=b.loss?a:b);
  }));
  const assignment=match(choices.map(row=>row.map(x=>x.loss)));
  for(let i=0;i<items.length;i++){
   const entry=choices[i][assignment[i]];
   if(entry.loss>=1e4)return null;
   items[i].forEach((id,j)=>out[id]=entry.colors[j]);
  }
 }
 return out;
}
function assess(candidate,loose,obs,cost,palette){
 if(!candidate||!check(candidate).ok)return null;
 let caution=false,moved=0;
 for(let i=0;i<150;i++){
  const a=loose[i],b=candidate[i],x=obs[i];
  if(a===b)continue;
  if(!x||x.locked)return null;
  const d=cost[i][b],loss=d-cost[i][a],gap=distance(palette[a],palette[b]);
  // A forced jump across unrelated colors usually indicates an upside-down
  // photo. Leave that to orientation repair or manual review.
  if(d>.42||loss>.20||loss>gap*1.04+.004||x.q<.15)return null;
  if(loss>gap*.56+.001||d>.18||x.q<.5||gap<.012)caution=true;
  moved++;
 }
 if(moved>22)return null;
 return {candidate,caution};
}
function differences(base,s,faces){
 const changes=[];
 s.forEach((after,i)=>{if(after!==base[i])changes.push({face:face(i),i:i%25,before:base[i],after})});
 return changes.length?{faces:unpack(s,faces),changes}:null;
}
// Missing readings and explicit corrections stay fixed. On each new scan,
// re-fit all observed stickers, even those captured before their center.
export function recognize(faces,samples,locks=[]){
 const base=faces.flatMap(a=>a||Array(25).fill(-1));
 const raw=indices.flatMap(f=>faces[f]&&samples?.[f]||Array(25).fill(null));
 const manual=indices.flatMap(f=>locks?.[f]||Array(25).fill(false));
 const complete=faces.every(Boolean),uncertain=indices.map(()=>[]);
 const count=raw.filter(Boolean).length;
 if(!count)return {faces,uncertain,proposal:null,count};
 const {obs,initial}=observations(raw,base,manual);
 let palette=initial,offsets=freshOffsets(),cost,counts,loose;
 for(let pass=0;pass<6;pass++){
  cost=costs(obs,palette,offsets);
  loose=nearest(obs,base,cost);
  counts=complete?balanced(obs,base,cost):null;
  if(pass<5)({palette,offsets}=train(obs,counts||loose,initial,palette,offsets));
 }
 let out=loose,proposal=null;
 if(complete&&counts&&!check(loose).ok){
  const choice=assess(counts,loose,obs,cost,palette)||
    assess(pieceFit(obs,base,cost,counts),loose,obs,cost,palette);
  if(choice){
   if(choice.caution)proposal=differences(loose,choice.candidate,faces);
   else out=choice.candidate;
  }else{
   // Preserve even counts when a well-separated palette is paired with
   // one or more rotated photos. Do not make large unsupported changes.
   const near=counts.every((v,i)=>v===loose[i]||
     (cost[i][v]<.12&&cost[i][v]-cost[i][loose[i]]<.033));
   if(near)out=counts;
  }
 }
 obs.forEach((x,i)=>{
  if(!x||x.locked)return;
  const c=out[i],alt=indices.filter(k=>k!==c).sort((a,b)=>cost[i][a]-cost[i][b])[0];
  const d=cost[i][c],margin=cost[i][alt]-d;
  const spacing=distance(palette[c],palette[alt]);
  if(x.q<.48||d>.21||margin<Math.max(.002,.16*spacing)||spacing<.009)
    uncertain[x.f].push(i%25);
 });
 return {faces:unpack(out,faces),uncertain,proposal,count,palette};
}
export function suggestColors(faces,samples,locks=[]){
 if(!samples?.some(Boolean)||!faces.every(Boolean))return null;
 const read=recognize(faces,samples,locks),suggested=read.proposal?.faces||read.faces;
 if(!check(suggested.flat()).ok)return null;
 return differences(faces.flat(),suggested.flat(),faces);
}
