import {add,scale,cross,dot,N,H,V,solved,pos,hex,turns} from './cube.js';

const rad=Math.PI/180;
const turn=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));
const xyz=(p,n,d)=>add(p,scale(n,d));
const tint=(rgb,amount)=>'rgb('+rgb.map(c=>Math.max(0,Math.min(255,Math.round(c+amount)))).join(',')+')';
const mixes=[
 [239,244,253],[251,47,61],[13,206,121],[255,213,9],[255,122,20],[32,111,252],[63,70,83]
];
function rounded(ctx,points,r){
 ctx.beginPath();
 const start=points[0],end=points[3];
 ctx.moveTo((end[0]+start[0])/2,(end[1]+start[1])/2);
 for(let i=0;i<4;i++){
  const p=points[i],prev=points[(i+3)%4],next=points[(i+1)%4];
  ctx.lineTo(p[0]+(prev[0]-p[0])*r,p[1]+(prev[1]-p[1])*r);
  ctx.quadraticCurveTo(p[0],p[1],p[0]+(next[0]-p[0])*r,p[1]+(next[1]-p[1])*r);
 }
 ctx.closePath();
}
function paint(ctx,c){ctx.fillStyle=c;ctx.fill()}
function line(ctx,c,w){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
export function paintCube(ctx,w,h,state,yaw,pitch,active=-1,angle=0,emphasis=false,large=false){
 const horizontal=[Math.cos(yaw),0,-Math.sin(yaw)],eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],up=cross(eye,horizontal);
 const distance=24;
 const mainSize=Math.min(w*(large?.91:.88),h*(large?.92:.9))/7.75;
 const zoom=mainSize*(angle?1-.046*Math.abs(Math.sin(angle*2)):1);
 const proj=p=>{
  const z=zoom*distance/(distance-dot(p,eye));
  return [w/2+dot(horizontal,p)*z,h/2-dot(up,p)*z-zoom*.16];
 };
 ctx.clearRect(0,0,w,h);
 const t=turns[active],axis=t?.n,layer=t?2-t.depth:0;
 const transform=v=>turn(v,axis,-angle);
 const chunks=[[],[],[]];
 for(let i=0;i<150;i++){
  const f=solved[i],p=pos[i],v=t?dot(p,axis)-layer:0,spin=!!angle&&v===0;
  let n=N[f],a=H[f],b=V[f],o=xyz(p,n,.5);
  if(spin){n=transform(n);a=transform(a);b=transform(b);o=transform(o)}
  if(dot(n,eye)*distance<=dot(n,o)+.001)continue;
  chunks[1+Math.sign(v)].push({n,a,b,o,id:state[i]??-1,selected:v===0});
 }
 if(angle)for(const side of [-1,1]){
  if(Math.abs(layer+side)>2)continue;
  for(const rotating of [false,true]){
   const n=scale(axis,rotating?side:-side),corner=scale(axis,layer+side*.5);
   if(dot(n,eye)*distance<=dot(n,corner))continue;
   const a=rotating?transform(H[t.f]):H[t.f],b=rotating?transform(V[t.f]):V[t.f];
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const o=xyz(xyz(corner,a,i),b,j);
    chunks[rotating?1:1+side].push({o,a,b,n,id:-2});
   }
  }
 }
 const side=t?dot(eye,axis)*distance-layer:0;
 const order=side>.5?[0,1,2]:side<-.5?[2,1,0]:[0,2,1];
 const unit=zoom/50;
 for(const group of order){
  const tiles=chunks[group];
  tiles.sort((a,b)=>dot(a.o,eye)-dot(b.o,eye));
  for(const {o,n,a,b,id,selected} of tiles){
   const points=(r,d=0)=>corners.map(([x,y])=>proj(xyz(xyz(xyz(o,a,r*x),b,r*y),n,d)));
   const q=points(.503);
   rounded(ctx,q,.086);paint(ctx,'#07090d');line(ctx,'#08090d',1.25*unit);
  }
  for(const {o,n,a,b,id,selected} of tiles){
   const points=(r,d=0)=>corners.map(([x,y])=>proj(xyz(xyz(xyz(o,a,r*x),b,r*y),n,d)));
   const base=points(.488,.002);
   const gradient=(points,c1,c2)=>{
    const p=points.slice().sort((a,b)=>a[1]+a[0]*.32-b[1]-b[0]*.32);
    const [x,y]=p[0],[u,v]=p[3];
    const g=ctx.createLinearGradient(x,y,u,v);g.addColorStop(0,c1);g.addColorStop(1,c2);return g;
   };
   const top=dot(n,up),left=dot(n,horizontal),front=dot(n,eye);
   rounded(ctx,base,.14);
   paint(ctx,gradient(base,top>.3?'#3b3e46':'#262832','#06070b'));
   line(ctx,'#05070b',.85*unit);
   if(id===-2)continue;
   const rgb=mixes[id]||mixes[6];
   const stripe=points(.441,.013);
   rounded(ctx,stripe,.132);paint(ctx,'#06080b');line(ctx,'#050609',1.45*unit);
   const bright=top*18-left*12+front*6+2;
   const topSurface=points(.431,.027);
   rounded(ctx,topSurface,.135);
   paint(ctx,gradient(topSurface,tint(rgb,bright+9),tint(rgb,bright-21)));
   const face=points(.411,.031);
   rounded(ctx,face,.102);
   const variation=(dot(o,up)-dot(o,horizontal))*1.15;
   paint(ctx,gradient(face,tint(rgb,bright+11+variation),tint(rgb,bright-7+variation)));
   line(ctx,gradient(face,'rgba(255,255,255,.54)','rgba(255,255,255,.035)'),1.05*unit);
   if(id<0){
    rounded(ctx,face,.108);paint(ctx,'rgba(14,17,23,.57)');
   }
   if(emphasis&&!selected){
    rounded(ctx,base,.145);paint(ctx,'rgba(7,11,19,.49)');
   }
   if(emphasis&&selected){
    rounded(ctx,topSurface,.132);line(ctx,'rgba(255,255,255,.84)',1.15*unit);
   }
  }
 }
}
export class CubeView{
 constructor(canvas){
  this.el=canvas;this.ctx=canvas.getContext('2d');
  this.state=solved;this.active=-1;this.angle=0;this.rotating=false;
  this.yaw=35*rad;this.pitch=27*rad;
  this.observer=new ResizeObserver(()=>this.draw());this.observer.observe(canvas);
  let origin;
  canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);
   origin={x:e.clientX,y:e.clientY,a:this.yaw,b:this.pitch};
   canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e=>{
   if(!origin||!canvas.hasPointerCapture(e.pointerId))return;
   this.yaw=origin.a-(e.clientX-origin.x)*.012;
   this.pitch=Math.max(-1.56,Math.min(1.56,origin.b+(e.clientY-origin.y)*.012));
   this.queue();
  });
  canvas.addEventListener('lostpointercapture',()=>{origin=null;canvas.classList.remove('dragging')});
  canvas.addEventListener('keydown',e=>{
   if(!e.key.startsWith('Arrow'))return;e.preventDefault();
   this.yaw+=e.key==='ArrowLeft'?.28:e.key==='ArrowRight'?-.28:0;
   this.pitch=Math.max(-1.56,Math.min(1.56,this.pitch+(e.key==='ArrowUp'?.24:e.key==='ArrowDown'?-.24:0)));
   this.queue();
  });
  canvas.addEventListener('dblclick',()=>this.reset());
 }
 queue(){
  if(!this.req)this.req=requestAnimationFrame(()=>{this.req=0;this.draw()});
 }
 reset(yaw=35,pitch=27){this.yaw=yaw*rad;this.pitch=pitch*rad;this.draw()}
 set(state,m=-1){this.state=state;this.active=m;this.angle=0;this.draw()}
 draw(){
  const w=this.el.clientWidth,h=this.el.clientHeight;if(!w||!h)return;
  const ratio=Math.min(window.devicePixelRatio||1,2.5);
  if(this.el.width!==Math.round(w*ratio)||this.el.height!==Math.round(h*ratio)){
   this.el.width=Math.round(w*ratio);this.el.height=Math.round(h*ratio);
  }
  this.ctx.setTransform(ratio,0,0,ratio,0,0);
  paintCube(this.ctx,w,h,this.state,this.yaw,this.pitch,this.active,this.angle,this.active!==-1&&this.highlight!==false,this.el.closest('.expanded'));
 }
 animate(m,duration){
  this.active=m;this.rotating=true;
  const a=[Math.PI/2,Math.PI,-Math.PI/2][m%3],start=performance.now();
  return new Promise(resolve=>{
   const frame=now=>{
    const t=Math.min(1,Math.max(0,(now-start)/duration));
    this.angle=a*(t*t*(3-2*t));
    this.draw();
    if(t<1) requestAnimationFrame(frame);
    else{this.angle=0;this.rotating=false;resolve()}
   };
   requestAnimationFrame(frame);
  });
 }
}
