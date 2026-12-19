// A sticker has a cubie position and an outward normal. Front is +Z, up is +Y.
export const names = 'URFDLB', labels = ['Top','Right','Front','Bottom','Left','Back'];
export const colors=['White','Red','Green','Yellow','Orange','Blue'];
export const hex = ['#f7f9ff','#ff394b','#16d98c','#ffdb23','#ff8525','#2377ff'];
export const N=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
export const H=[N[1],N[5],N[1],N[1],N[2],N[4]], V=[N[2],N[3],N[3],N[5],N[3],N[3]];
export const range=n=>Array.from({length:n},(_,i)=>i);
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const face=i=>Math.floor(i/25);
export const solved=range(150).map(face);
export const pos=solved.map((f,i)=>add(scale(N[f],2),add(scale(H[f],i%5-2),scale(V[f],Math.floor((i%25)/5)-2))));
export const index=(p,f)=>25*f+12+dot(p,H[f])+5*dot(p,V[f]);
const cubies=seq=>seq.split(' ').map(s=>{
 const ids=Array.from(s,c=>names.indexOf(c)),p=ids.reduce((x,f)=>add(x,scale(N[f],2)),[0,0,0]);
 return ids.map(f=>index(p,f));
});
export const cor=cubies('URF UFL ULB UBR DFR DLF DBL DRB');
export const mid=cubies('UR UF UL UB DR DF DL DB FR FL BL BR');
export const wing=mid.flatMap(([i,j])=>[[i,j],[j,i]].map(([x,y])=>{
 const a=face(x),b=face(y),p=add(pos[x],cross(N[a],N[b]));
 return [index(p,a),index(p,b)];
}));
const centers=ids=>N.flatMap((_,f)=>ids.map(i=>[f*25+i]));
export const diag=centers([6,8,18,16]),plus=centers([7,13,17,11]);
export const orbits=[cor,mid,wing,diag,plus];
export const parts=['corners','middle edges','outer edges','diagonal centers','side centers'];
export const inv=m=>3*Math.floor(m/3)+2-m%3;
export const reverse=ms=>ms.slice().reverse().map(inv);
export const turns=range(45).map(m=>{
 const t=Math.floor(m/3),depth=Math.floor(t/6),f=t%6,n=N[f],num=m%3+1;
 const rot=a=>{
   for(let i=0;i<num;i++) a=add(scale(n,dot(n,a)),cross(a,n));
   return a;
 };
 const perm=pos.map((p,i)=>{
   if(dot(n,p)!==2-depth) return i;
   const r=rot(N[face(i)]);
   return index(rot(p),N.findIndex(v=>dot(v,r)===1));
 });
 return {f,n,depth,num,perm,token:(depth?depth+1:'')+names[f]+['','2',"'"][num-1]};
});
export const parse=s=>s.trim()?s.trim().split(/\s+/).map(w=>{
 const i=turns.findIndex(t=>t.token===w);
 if(i<0) throw Error('Unknown move '+w);
 return i;
}):[];
export const format=ms=>ms.map(m=>turns[m].token).join(' ');
export function apply(state,ms) {
 let a=state.slice(),b=new Array(150);
 for(const m of ms){const p=turns[m].perm; for(let i=0;i<150;i++)b[p[i]]=a[i]; [a,b]=[b,a];}
 return a;
}
export function rotateFace(a,r=1){
 let b=a.slice();for(let i=0;i<r;i++){const prev=b;b=range(25).map(j=>prev[20-5*(j%5)+Math.floor(j/5)])}return b;
}
export const parity=a=>{let p=0;for(let i=0;i<a.length;i++)for(let j=0;j<i;j++)if(a[i]>a[j])p^=1;return p};
const dictionaries=orbits.slice(0,3).map((arr,g)=>{
 const d={};
 arr.forEach((ids,i)=>{
  const a=ids.map(face);
  for(let r=0;r<(g===2?1:ids.length);r++){
   d[a.join('')]=[i,r];a.unshift(a.pop());
  }
 });
 return d;
});
export function readPieces(state,g){
 const p=[],o=[],bad=[],seen=new Map(),dict=dictionaries[g];
 orbits[g].forEach((ids,j)=>{
  const piece=dict[ids.map(i=>state[i]).join('')];
  if(!piece){bad.push(...ids);return;}
  const [id,r]=piece;p.push(id);o.push(r);
  if(seen.has(id))bad.push(...ids,...orbits[g][seen.get(id)]);
  seen.set(id,j);
 });
 return {p,o,bad};
}
export function check(state){
 const errors=[],mark=new Set(),counts=range(6).map(f=>state.filter(x=>x===f).length);
 const issue=(text,ids=[])=>{errors.push(text);ids.forEach(i=>mark.add(i))};
 if(state.length!==150||state.some(x=>!Number.isInteger(x)||x<0||x>=6))issue('Fill in every sticker before solving.');
 for(let f=0;f<6;f++)if(state[25*f+12]!==f)issue(labels[f]+' has the wrong center.',[25*f+12]);
 if(counts.some(x=>x!==25)) issue('Each color needs 25 stickers.');
 for(let g=3;g<=4;g++){
  const ids=orbits[g].flat(),cs=N.map((_,f)=>ids.filter(i=>state[i]===f).length);
  if(cs.some(x=>x!==4))issue('Check the '+parts[g]+'. Each color needs four.',ids.filter(i=>cs[state[i]]>4));
 }
 const pcs=[0,1,2].map(g=>readPieces(state,g));
 pcs.forEach(({bad},g)=>{if(bad.length)issue('Check the highlighted '+parts[g]+'. A piece is duplicated or has impossible colors.',bad)});
 if(!pcs[0].bad.length && pcs[0].o.reduce((a,b)=>a+b,0)%3)issue('Corner twists do not balance. Check the corners and face directions.');
 if(!pcs[1].bad.length && pcs[1].o.reduce((a,b)=>a+b,0)%2)issue('A middle edge is flipped. Check the middle edge colors and face directions.');
 if(!pcs[0].bad.length&&!pcs[1].bad.length&&parity(pcs[0].p)!==parity(pcs[1].p)) issue('The corners and middle edges do not match. Check the orientation of each face.');
 return {errors,mark,counts,pcs,ok:!errors.length};
}
