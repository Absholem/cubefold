// Two-stage coordinate search for the 3×3 formed by corners and middle edges.
// Build compact transition and distance tables in the worker at first use.
import {solved,range,apply,readPieces} from './cube.js';
const first=range(18),second=[0,1,2,4,7,9,10,11,13,16];
const trans=first.map(m=>{
 const s=apply(solved,[m]);
 return [readPieces(s,0),readPieces(s,1)];
});
function encodePerm(a,n,offset=0) {
 let v=0,seen=0;
 for(let i=0;i<n;i++){
  const x=a[i+offset]-offset;
  let less=seen&((1<<x)-1);
  less=less-((less>>1)&0x55);less=(less&0x33)+((less>>2)&0x33);
  v=v*(n-i)+x-((less+(less>>4))&15);
  seen|=1<<x;
 }
 return v;
}
function decodePerm(num,n){
 const a=new Uint8Array(n);
 for(let i=n-1;i>=0;i--){
  let k=n-i;a[i]=num%k;num=Math.floor(num/k);
  for(let j=i+1;j<n;j++)if(a[j]>=a[i])a[j]++;
 }
 return a;
}
function encodeOri(a,b){
 let v=0;for(let i=0;i<a.length-1;i++)v=v*b+a[i];return v;
}
function decodeOri(v,b,n){
 let a=new Uint8Array(n),sum=0;
 for(let i=n-2;i>=0;i--){a[i]=v%b;sum+=a[i];v=Math.floor(v/b);}
 a[n-1]=(b-sum%b)%b;return a;
}
const masks=[],midIndex=new Int16Array(4096);
for(let i=4095;i>=0;i--){
 let n=0;for(let j=i;j;j&=j-1)n++;
 if(n===4){midIndex[i]=masks.length;masks.push(i)}
}
function encodeSlice(a){
 let x=0;for(let i=0;i<12;i++)if(a[i]>=8)x|=1<<i;
 return midIndex[x];
}
function oriTable(size,g,n,b){
 const tab=new Uint16Array(size*18),t=new Uint8Array(n);
 for(let i=0;i<size;i++){
  const a=decodeOri(i,b,n);
  for(let m=0;m<18;m++){
   const {p,o}=trans[m][g];
   for(let j=0;j<n;j++)t[j]=(a[p[j]]+o[j])%b;
   tab[i*18+m]=encodeOri(t,b);
  }
 }
 return tab;
}
function sliceTable(){
 const tab=new Uint16Array(495*18);
 for(let i=0;i<495;i++)for(let m=0;m<18;m++){
  let mask=0;
  const {p}=trans[m][1];
  for(let k=0;k<12;k++)if(masks[i]&(1<<p[k]))mask|=1<<k;
  tab[i*18+m]=midIndex[mask];
 }
 return tab;
}
function permTable(size,g,n,off=0){
 const tab=new Uint16Array(size*10),t=new Uint8Array(n);
 for(let i=0;i<size;i++){
  let a=decodePerm(i,n);
  for(let m=0;m<10;m++){
   const {p}=trans[second[m]][g];
   for(let k=0;k<n;k++)t[k]=a[p[k+off]-off];
   tab[i*10+m]=encodePerm(t,n);
  }
 }
 return tab;
}
function distances(left,right,width,queue){
 const r=right.length/width,sz=left.length/width*r;
 const table=new Uint8Array(sz);table.fill(255);table[0]=0;queue[0]=0;
 let end=1;
 for(let h=0;h<end;h++){
  const z=queue[h],d=table[z]+1,a=Math.floor(z/r)*width,b=(z%r)*width;
  for(let m=0;m<width;m++){
   const dst=left[a+m]*r+right[b+m];
   if(table[dst]===255){queue[end++]=dst;table[dst]=d}
  }
 }
 return table;
}
let tables;
function setup(){
 const a=oriTable(2187,0,8,3),b=oriTable(2048,1,12,2),c=sliceTable(),
 d=permTable(40320,0,8),e=permTable(40320,1,8),f=permTable(24,1,4,8);
 const queue=new Uint32Array(2187*495);
 return {a,b,c,d,e,f,ac:distances(a,c,18,queue),bc:distances(b,c,18,queue),
  df:distances(d,f,10,queue),ef:distances(e,f,10,queue)};
}
const successors=list=>range(7).map(i=>list.map((m,j)=>[Math.floor(m/3),j])
 .filter(([f])=>i!==f&&i!==f+3).map(([,j])=>j));
const nextA=successors(first),nextB=successors(second);
export function solveCore(s){
 const co=readPieces(s,0),ed=readPieces(s,1);
 const x=encodeOri(co.o,3),y=encodeOri(ed.o,2),z=encodeSlice(ed.p);
 if(!x&&!y&&!z&&!encodePerm(co.p,8)&&!encodePerm(ed.p,8)&&!encodePerm(ed.p,4,8))return [];
 const {a,b,c,d,e,f,ac,bc,df,ef}=tables??=setup();
 let path=[],tail=[],found=null;
 function phase2(u,v,w,depth,prev){
  if(df[u*24+w]>depth||ef[v*24+w]>depth)return false;
  if(!depth)return u===0&&v===0&&w===0;
  const opts=nextB[prev];
  for(let j=0;j<opts.length;j++){
   const t=opts[j],m=second[t];
   if(phase2(d[u*10+t],e[v*10+t],f[w*10+t],depth-1,Math.floor(m/3))){
    tail.push(m);return true;
   }
  }
  return false;
 }
 function enter(){
  const st=apply(s,path),c=readPieces(st,0).p,e=readPieces(st,1).p;
  const u=encodePerm(c,8),v=encodePerm(e,8),w=encodePerm(e,4,8);
  for(let n=Math.max(df[u*24+w],ef[v*24+w]);n<=18;n++){
   if(phase2(u,v,w,n,6)){found=[...path,...tail.reverse()];return true}
  }
  return false;
 }
 function phase1(u,v,w,depth,prev){
  if(ac[u*495+w]>depth||bc[v*495+w]>depth)return false;
  if(!depth)return u===0&&v===0&&w===0&&enter();
  const options=nextA[prev];
  for(let j=0;j<options.length;j++){
   const t=options[j];path.push(t);
   if(phase1(a[u*18+t],b[v*18+t],c[w*18+t],depth-1,Math.floor(t/3)))return true;
   path.pop();
  }
  return false;
 }
 for(let l=Math.max(ac[x*495+z],bc[y*495+z]);l<=12;l++){
  if(phase1(x,y,z,l,6))return found;
 }
 throw Error('Could not solve the corners and middle edges.');
}
