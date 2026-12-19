import {colors,labels,hex,solved,turns,parse,apply,range,rotateFace,check,inv,format} from './cube.js';
import {recognize,suggestColors} from './balance.js';
import {centerWarning} from './lighting.js';
import {CubeView} from './view.js';
import {icon} from './icons.js';
import {Crop,photoCanvas,loadPhoto} from './scan.js';
import {solve,repairOrientation} from './solver.js';

const $=s=>document.querySelector(s);
const panel=$('#panel'),dialog=$('#dialog'),sheet=$('#sheet'),preview=$('.preview');
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
const order=[2,1,5,4,0,3],above=[5,0,0,2,0,0];
const sample=apply(solved,parse("R U' 2F R' 2D2 B 2R' D2 F2 L' 2U R2 2B' F U' 2R L2 2F D' B2 R U2 2D F'"));
const view=new CubeView($('#cube'));
const storeKey='cubefold-v1';
const blank=()=>({faces:Array(6).fill(null),refs:Array(6).fill(null),samples:Array(6).fill(null),locks:Array(6).fill(null),uncertain:range(6).map(()=>[]),current:2,step:0,solution:null,index:0,demo:false});
function read(k){try{return localStorage.getItem(k)}catch{return null}}
function write(k,v){try{localStorage.setItem(k,v);return true}catch{return false}}
function restore(){
 try{
  const d=JSON.parse(read(storeKey));
  if(d&&d.faces.length===6&&d.faces.every((f,i)=>!f||(f.length===25&&f[12]===i&&f.every(c=>Number.isInteger(c)&&c>=0&&c<6)))&&order.includes(d.current)&&(!d.step||d.faces.every(Boolean))&&(d.step!==2||d.solution?.moves))return d;
 }catch{}
 return blank();
}
let state=restore(),report,fix,calibration,job,working=false,timer,stream,crop,editor=null,mode='',request=0;
let playing=false,playTimer,delay=2200,highlight=true,animating=false;
let noticed=false,reviewItems=[];
function normalizeData(){
 state.refs??=Array(6).fill(null);
 state.samples??=Array(6).fill(null);
 state.locks??=Array(6).fill(null);
 state.uncertain??=range(6).map(()=>[]);
}
normalizeData();
function updateColors(){
 const fit=recognize(state.faces,state.samples,state.locks);
 state.faces=fit.faces;
 state.uncertain=fit.uncertain;
}
function persist(){
 if(!write(storeKey,JSON.stringify(state))&&!noticed){noticed=true;toast('Browser storage is off. Keep this page open to keep your scan.')}
}
function theme(isDark){
 document.documentElement.dataset.theme=isDark?'dark':'light';
 $('meta[name=theme-color]').content=isDark?'#101114':'#f5f6f8';
 $('#theme').innerHTML=icon(isDark?'sun':'moon',21);
 $('#theme').title='Switch to '+(isDark?'light':'dark')+' mode';$('#theme').setAttribute('aria-label',$('#theme').title);
}
theme(read('cf-theme')==='dark');
const button=(a,text,glyph='',style='btn',extra='')=>'<button class="'+style+'" data-action="'+a+'" '+extra+'>'+(glyph?icon(glyph):'')+text+'</button>';
const circle=(action,text,glyph)=>button(action,'',glyph,'flat round','title="'+text+'" aria-label="'+text+'"');
function toast(text){
 const el=$('#toast');el.textContent=text;el.classList.add('show');clearTimeout(timer);
 timer=setTimeout(()=>el.classList.remove('show'),3200);
}
function centerName(f){return colors[f].toLowerCase()}
function colorWord(f){return '<span class="colorword" style="--swatch:'+hex[f]+'">'+centerName(f)+'</span>'}
function directions(f){
 return 'Hold the '+colorWord(f)+' center facing you and the '+colorWord(above[f])+' center on top.';
}
function smallCube(f){
 const top=above[f];
 const plane=(transform,base,center)=>{
  let grid='';
  for(let i=0;i<25;i++)grid+='<rect x="'+(i%5*10+.55)+'" y="'+(Math.floor(i/5)*10+.55)+'" width="8.9" height="8.9" rx="1.45" fill="'+(i===12?center:base)+'"/>';
  return '<g transform="'+transform+'"><rect width="50" height="50" rx="2.1" fill="#aeb4be"/>'+grid+'</g>';
 };
 return '<svg class="orientation" aria-hidden="true" viewBox="0 0 99 104">'+plane('matrix(1 .43 -.81 .48 42 3)','#edf0f5',hex[top])+plane('matrix(.81 -.48 0 1.04 51.5 48.5)','#c6cbd4','#c6cbd4')+plane('matrix(1 .43 0 1.04 1.5 27)','#e6e9ef',hex[f])+'</svg>';
}
function faceGrid(f,a,marked){
 return '<span class="mini">'+range(25).map(i=>{
  const c=a?a[i]:i===12?f:-1;
  return '<i class="'+(!a&&i===12?'middle ':'')+(marked?.has(f*25+i)?'bad':'')+'" '+(c>=0?'style="background:'+hex[c]+'"':'')+'></i>'
 }).join('')+'</span>';
}
function faceButtons(review=false){
 return '<div class="facerow">'+order.map(f=>{
  const a=state.faces[f],wrong=review&&a.some((_,i)=>report.mark.has(f*25+i)),sel=!review&&f===state.current;
  return '<button data-action="face" data-value="'+f+'" class="facebtn '+(sel?'active':'')+'" aria-label="'+(review?'Edit ':'Select ')+labels[f]+' face'+(wrong?', check colors':a?', saved':'')+'" '+(review?'':'aria-pressed="'+sel+'"')+'><span class="frame '+(a?'full':'')+'">'+faceGrid(f,a,review?report.mark:null)+'</span>'+labels[f]+(a?'<span class="saved '+(wrong?'error':'')+'">'+icon(wrong?'alert':'check',12)+'</span>':'')+'</button>';
 }).join('')+'</div>';
}
function orientation(f){return [[-30,61],[120,24],[35,27],[-30,-61],[-60,24],[210,24]][f]}
function resetView(){
 if(state.step===0)view.reset(...orientation(state.current));
 else view.reset();
}
function scanModel(){
 if(!state.faces.some(Boolean))return sample;
 return state.faces.flatMap((a,f)=>a||range(25).map(i=>i===12?f:-1));
}
function steps(){
 $('.steps').innerHTML=['Scan','Review','Solve'].map((s,i)=>'<li class="'+(i===state.step?'current':i<state.step?'done':'')+'" '+(i===state.step?'aria-current="step"':'')+'><button data-action="step" data-value="'+i+'" aria-label="'+s+'" '+(i===state.step||i===1&&!state.faces.every(Boolean)||i===2&&!state.solution?'disabled':'')+'><b>'+(i<state.step?icon('check',17):i+1)+'</b><span>'+s+'</span></button></li>').join('');
}
function render(reset=false){
 steps();$('#layer-toggle').innerHTML='';
 $('#previewname').textContent=state.demo?'Sample cube':'3D preview';
 const has=state.faces.some(Boolean);
 $('#foottools').innerHTML=has?button('restart','Start over','reset','flat'):button('sample','Try a sample cube','shuffle','flat');
 $('#workspace').dataset.stage=state.step;
 if(!state.step)renderScan();
 if(state.step===1)renderReview();
 if(state.step===2)renderPlayer();
 if(reset)resetView();
}
function renderScan(){
 const f=state.current,n=state.faces.filter(Boolean).length;
 view.set(scanModel());
 panel.innerHTML='<div class="row"><h2>Scan faces</h2><div class="count"><b>'+n+' / 6</b> scanned</div></div>'+faceButtons()+
 '<div class="rule"></div><div class="prompt">'+smallCube(f)+'<div><h3>'+labels[f]+' face</h3><p>'+directions(f)+'</p></div></div>'+
 '<div class="actions">'+button('camera',state.faces[f]?'Retake photo':'Open camera','camera','btn primary')+
 '<div class="buttons">'+button('file','Upload photo','image')+button('manual',state.faces[f]?'Edit colors':'Enter manually','grid')+'</div>'+
 (n===6?button('review','Review all faces','','flat'):'')+'</div>';
}
function stopStream(){
 request++;
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 if(crop){crop.destroy();crop=null}
}
function close(){
 stopStream();dialog.close();sheet.innerHTML='';mode='';editor=null;
}
function modal(type,title,content){
 mode=type;
 sheet.innerHTML='<div class="row modalhead"><h2 id="modal-title">'+title+'</h2>'+circle('close','Close','close')+'</div>'+content;
 dialog.dataset.kind=type;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
function phone(){
 pause();
 modal('phone','Open on your phone','<p>Scan this code with your phone’s camera to open Cubefold.</p><img class="qr" src="./phone.svg" alt="QR code for Cubefold"><p class="qr-note">Your scan and move history stay in the browser you use. Start scanning on your phone.</p>'+button('close','Done','','btn primary wide'));
}
function guide(){
 pause();
 modal('guide','How to use Cubefold','<div class="guide">'+
 '<h3>1. Scan six faces</h3><p>Start with the green center facing you and white on top. Turn the <strong>whole cube</strong> to show each side. Keep the layers together. Follow the center colors below for each photo.</p>'+
 '<div class="orientation-list">'+order.map(f=>'<div>'+smallCube(f)+'<div><strong>'+labels[f]+'</strong><br>'+colors[f]+' facing you<br>'+colors[above[f]]+' on top</div></div>').join('')+'</div>'+
 '<p>Line up the four corners in the grid and tap <strong>Save scan</strong>. Turn the whole cube for each photo. If you see glare, tilt the cube slightly or move away from direct light. You can also upload photos or enter colors manually. The preview shows an example until you save your first face.</p>'+
 '<h3>2. Check your colors</h3><p>Scan all six faces before correcting colors. Cubefold adjusts for lighting in each photo and learns the six colors from the centers and the other stickers. It checks the pieces and looks for 25 stickers per color.</p><p>Review any uncertain readings together, or tap a face to edit or rotate it. Manual choices stay fixed. If your cube uses pink instead of red, scan the pink center as the right face. The guide displays it as red.</p>'+
 '<h3>3. Follow the moves</h3><p>Start with green in front and white on top. Keep the same grip through the entire solve, even when the middle layer moves. Dragging the preview only changes your view.</p>'+
 '<p><strong>R, L, U, D, F, B</strong> mean right, left, top, bottom, front and back. A turn is clockwise when looking straight at that face. A prime (′) means counterclockwise and a trailing 2 means a half turn.</p>'+
 '<p><strong>2R</strong> turns only the second layer from the right. <strong>3R</strong> turns only the middle layer in the same direction. Each turn also has a plain-language instruction.</p>'+
 '<p>Photos are processed locally. Color readings and your place in the solution are saved in this browser. Start over to clear them.</p></div>'+button('close','Got it','','btn primary wide'));
}
function transition(step){
 pause();working=false;endWork();state.step=step;fix=null;persist();render(true);
}
function loadSample(){
 state=blank();state.demo=true;state.faces=range(6).map(f=>sample.slice(f*25,f*25+25));transition(1);
}
function newCube(){
 pause();if(state.demo||!state.faces.some(Boolean)){clearState();return}
 modal('restart','Start over?','<p>This will clear the faces and solution saved in this browser.</p><div class="buttons spaced">'+button('close','Cancel')+button('clear','Start over','','btn primary')+'</div>');
}
function clearState(){close();state=blank();transition(0);window.scrollTo({top:0})}
function faceChoice(f){
 if(state.step===1){state.current=f;editFace();return}
 state.current=f;persist();render(true);
}
function commitFace(){
 if(!editor||editor.grid.includes(-1))return;
 const f=state.current;
 state.faces[f]=editor.grid.slice();state.refs[f]=editor.ref;
 state.samples[f]=editor.samples.slice();
 state.locks[f]=editor.locks.slice();
 updateColors();
 if(editor.photo)state.demo=false;
 clearTimeout(timer);$('#toast').classList.remove('show');
 state.index=0;state.solution=null;fix=null;close();
 let next;
 for(let i=1;i<=6;i++){const j=order[(order.indexOf(f)+i)%6];if(!state.faces[j]){next=j;break}}
 if(next===undefined){transition(1);return}
 state.current=next;persist();render(true);toast(labels[f]+' face saved');
}
function editFace(result,quick=false){
 const f=state.current,existing=state.faces[f];
 let grid=result?.grid.slice()||existing?.slice()||range(25).map(i=>i===12?f:-1);
 const mismatch=!!result&&result.warn;
 const suspected=!result?range(25).filter(i=>state.uncertain[f].includes(i)||(state.step===1&&report?.mark.has(f*25+i))):[];
 grid[12]=f;
 editor={grid,locks:(!result&&state.locks[f])?state.locks[f].slice():Array(25).fill(false),samples:result?.samples.slice()||state.samples?.[f]?.slice()||Array(25).fill(null),ink:f,ref:result?(mismatch?null:result.samples[12]):state.refs[f],log:[],uncertain:result?.uncertain.filter(i=>i!==12)||suspected,photo:!!result,mismatch};
 if(quick&&!mismatch&&!result.poor){commitFace();return}
 const flagged=editor.uncertain.length;
 modal('edit',result?'Check '+labels[f].toLowerCase()+' face':labels[f]+' face',
 '<p class="editor-hint">'+directions(f)+'</p>'+
 (result?.poor?'<div class="notice warn">Several stickers are hard to read. Check for shadows or glare and try another photo.</div>':
 mismatch?'<div class="notice warn">Check that the center is '+centerName(f)+'. If the color looks off, try a different angle.</div>':
 result?'<p class="fit-note">Colors adjust as you scan. You can review them together after the last face.</p>':
 flagged?'<div class="notice warn">Check the stickers marked with a dot.</div>':'')+
 '<div class="edittools">'+button('fill','Fill face','fill','flat')+button('spin','Rotate','spin','flat')+button('undo','Undo','undo','flat')+'</div>'+
 '<div class="paintgrid" aria-label="Face colors"></div><p class="paint-label">Pick a color, then tap or drag over stickers.</p>'+
 '<div class="palette">'+[0,3,2,5,1,4].map(c=>'<button data-action="ink" data-value="'+c+'" aria-label="'+colors[c]+'" title="'+colors[c]+'" style="--swatch:'+hex[c]+'"></button>').join('')+'</div>'+
 '<div class="actions">'+button('save-face','Save face','check','btn primary')+
 ((existing||result)?button('rescan','Scan again','camera','flat'):'')+'</div>');
 const holder=$('.paintgrid');
 holder.innerHTML=range(25).map(i=>'<button class="paint" data-index="'+i+'" '+(i===12?'disabled':'')+'></button>').join('');
 let painting=false,last=-1;
 function stroke(e){
  const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.paint');
  if(!el||el.disabled)return;
  const i=+el.dataset.index;if(last===i)return;last=i;
  paint(i);
 }
 holder.onpointerdown=e=>{
  if(e.button!==0||e.target.disabled)return;
  logEdit();painting=true;last=-1;holder.setPointerCapture(e.pointerId);stroke(e);
 };
 holder.onpointermove=e=>{if(painting)stroke(e)};
 holder.onlostpointercapture=()=>{painting=false};
 holder.onclick=e=>{if(e.detail===0&&e.target.classList.contains('paint')){logEdit();paint(+e.target.dataset.index)}};
 refreshEdit();
}
function logEdit(){editor.log.push([editor.grid.slice(),editor.uncertain.slice(),editor.samples.slice(),editor.locks.slice()])}
function paint(i){
 if(i!==12){editor.locks[i]=true;editor.grid[i]=editor.ink;editor.uncertain=editor.uncertain.filter(v=>v!==i);refreshEdit()}
}
function refreshEdit(){
 const {grid,ink,uncertain,log}=editor;
 document.querySelectorAll('.paint').forEach((el,i)=>{
  el.style.background=hex[grid[i]]||'#454953';
  el.setAttribute('aria-label','Row '+(Math.floor(i/5)+1)+', column '+(i%5+1)+', '+(colors[grid[i]]||'empty')+(i===12?', fixed center':''));
  el.classList.toggle('unsure',uncertain.includes(i));el.classList.toggle('empty',grid[i]<0);
 });
 document.querySelectorAll('.palette button').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.value===ink));
 const left=grid.filter(x=>x===-1).length,save=$('[data-action="save-face"]');
 save.disabled=!!left;save.innerHTML=left?left+' sticker'+(left===1?'':'s')+' left':icon('check')+'Save face';
 $('[data-action="undo"]').disabled=!log.length;
}
function fill(){logEdit();editor.locks.fill(true);editor.samples.fill(null);editor.grid.fill(editor.ink);editor.grid[12]=state.current;editor.uncertain=[];refreshEdit()}
function spin(){
 logEdit();editor.grid=rotateFace(editor.grid);editor.samples=rotateFace(editor.samples);editor.locks=rotateFace(editor.locks);
 editor.uncertain=editor.uncertain.map(i=>5*(i%5)+4-Math.floor(i/5));refreshEdit();
}
function undo(){const prev=editor.log.pop();if(prev){[editor.grid,editor.uncertain,editor.samples,editor.locks]=prev;refreshEdit()}}
async function openCamera(){
 stopStream();
 const f=state.current;
 const token=request;
 const fallback=()=>modal('fallback','Take a photo','<p>'+directions(f)+'</p><p class="spaced">Live preview is unavailable. Use your phone’s camera app or select a photo, then line up the corners.</p><div class="actions spaced">'+button('capture-file','Take photo','camera','btn primary')+button('file','Upload photo','image')+button('manual','Enter manually','grid','flat')+'</div>');
 if(!navigator.mediaDevices?.getUserMedia){fallback();return}
 modal('camera',labels[f]+' face','<p>'+directions(f)+'</p><div class="live"><video autoplay muted playsinline></video><div class="reticle"></div><span id="loading">Waiting for camera access…</span></div><p class="camera-tip">Fit one face inside the grid.</p><div class="actions">'+button('snap','Capture face','camera','btn primary','disabled')+button('capture-file','Use phone camera','image','flat')+'</div>');
 try{
  const incoming=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1600},height:{ideal:1600}}});
  if(token!==request||mode!=='camera'){incoming.getTracks().forEach(t=>t.stop());return}
  stream=incoming;
  const el=$('video');el.srcObject=stream;el.muted=true;await el.play();
  if(token!==request)return;
  $('#loading').remove();$('[data-action="snap"]').disabled=false;
 }catch{
  if(token===request){stopStream();fallback()}
 }
}
function align(source,live=false){
 stopStream();const f=state.current;
 modal('align','Align '+labels[f].toLowerCase()+' face','<p>'+directions(f)+'</p><div class="cropbox"><canvas id="crop" aria-label="Drag corners to align the 5 by 5 grid"></canvas></div><p class="camera-tip">Drag the handles to the corners. Colors adjust as you scan all six faces.</p><div class="actions">'+button('quick-save','Save scan','scan','btn primary')+'<div class="buttons">'+button('read','Check colors','grid','flat')+button(live?'camera':'file',live?'Retake':'New photo',live?'camera':'image','flat')+'</div></div>');
 crop=new Crop($('#crop'),source,live);
}
function snap(){
 const el=$('video');
 if(!el||!el.videoWidth)return;
 align(photoCanvas(el,true),true);
}
function choose(which){
 if(mode)close();
 const input=$(which);input.value='';input.click();
}
for(const input of [$('#capture'),$('#upload')])input.onchange=async()=>{
 const file=input.files[0];if(!file)return;
 stopStream();const token=request;
 modal('loading','Opening photo','<p>Preparing the alignment grid…</p>');
 try{
  const source=await loadPhoto(file);
  if(token===request)align(source);
 }catch{
  if(token===request)modal('fallback','Couldn’t open this photo','<p>Use a JPEG, PNG, or another image your browser can display.</p><div class="actions spaced">'+button('file','Choose photo','image','btn primary')+button('manual','Enter manually','grid','flat')+'</div>');
 }finally{input.value=''}
};
function readPhoto(quick=false){
 if(!crop)return;
 const f=state.current,result=crop.read(state.refs,f);
 stopStream();
 result.warn=centerWarning(result.samples[12],f);
 result.poor=result.samples.filter(a=>a[3]<.45).length>=5;
 const faces=state.faces.slice(),samples=state.samples.slice(),locks=state.locks.slice();
 faces[f]=result.grid.slice();faces[f][12]=f;samples[f]=result.samples;locks[f]=null;
 const fit=recognize(faces,samples,locks);
 result.grid=fit.faces[f];result.uncertain=fit.uncertain[f];
 editFace(result,quick);
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  pause();
  if(mode==='camera'){close();toast('Camera paused. Reopen it to continue.')}
 }
});
window.addEventListener('pagehide',()=>{if(mode==='camera')close()});
function reviewReadings(){
 reviewItems=order.flatMap(f=>state.uncertain[f].map(i=>({f,i,c:state.faces[f][i]})));
 if(!reviewItems.length)return;
 const rows=reviewItems.map(({f,i,c},j)=>{
  const sample=state.samples[f][i].slice(0,3).map(Number);
  const position=labels[f]+' · Row '+(1+Math.floor(i/5))+', column '+(1+i%5);
  const palette=[0,3,2,5,1,4].map(k=>'<button data-action="reading" data-value="'+(j*6+k)+'" aria-pressed="'+(c===k)+'" aria-label="'+colors[k]+' for '+position+'" title="'+colors[k]+'" style="--swatch:'+hex[k]+'">'+icon('check',19)+'</button>').join('');
  return '<div class="reading"><div class="row"><strong>'+position+'</strong><span class="from-camera" title="Camera reading" style="background:rgb('+sample.join(',')+')"></span></div><div class="choices">'+palette+'</div></div>';
 }).join('');
 modal('uncertain','Review stickers','<p>The square shows the camera reading. Compare it with your cube and choose the matching color below.</p>'+rows+'<div class="confirm-row">'+button('confirm-readings','Confirm colors','check','btn primary wide')+'</div>');
}
function selectReading(code){
 const j=Math.floor(code/6),c=code%6;
 reviewItems[j].c=c;
 document.querySelectorAll('.reading')[j].querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.value===code));
}
function confirmReadings(){
 let changed=false;
 for(const {f,i,c} of reviewItems){
  changed ||= state.faces[f][i]!==c;
  state.faces[f][i]=c;
  state.locks[f]??=Array(25).fill(false);state.locks[f][i]=true;
 }
 if(changed){state.index=0;state.solution=null;updateColors()}
 else state.uncertain=range(6).map(()=>[]);
 close();transition(1);
}
function calibrationDialog(){
 if(!calibration)return;
 const {changes,faces}=calibration;
 const cards=order.filter(f=>changes.some(ch=>ch.face===f)).map(f=>{
  const cells=changes.filter(ch=>ch.face===f),mark=new Set(cells.map(ch=>ch.face*25+ch.i));
  return '<div class="comparison"><div><strong>'+labels[f]+'</strong><p>'+cells.length+' changed</p></div><div>Scanned'+faceGrid(f,state.faces[f],mark)+'</div><div>Suggested'+faceGrid(f,faces[f],mark)+'</div></div>';
 }).join('');
 modal('calibrate','Check suggested colors','<p>These changes match the colors learned from your photos and pass the cube checks. Compare the marked stickers with your cube.</p>'+cards+'<div class="actions spaced">'+button('accept-colors','Apply changes','check','btn primary')+button('close','Keep my colors','','flat')+'</div>');
}
function acceptColors(){
 if(!calibration)return;
 for(const c of calibration.changes){
  state.locks[c.face]??=Array(25).fill(false);state.locks[c.face][c.i]=true;
 }
 state.faces=calibration.faces;
 state.uncertain=state.uncertain.map((a,f)=>a.filter(i=>!state.locks[f]?.[i]));
 state.solution=null;state.index=0;close();transition(1);toast('Suggested colors applied');
}
function renderReview(){
 const s=state.faces.flat();report=check(s);
 view.set(s);calibration=!report.ok?suggestColors(state.faces,state.samples,state.locks):null;
 const n=state.uncertain.flat().length;
 const count=state.samples.filter(a=>a?.some(Boolean)).length;
 const reviewButton=n&&!calibration?button('uncertain','Review '+n+' sticker'+(n>1?'s':''),'scan','btn wide focus-review'):'';
 const counts=report.counts.map((n,i)=>'<span class="tally '+(n!==25?'off':'')+'" aria-label="'+colors[i]+' '+n+'"><i style="background:'+hex[i]+'"></i>'+n+'</span>').join('');
 panel.innerHTML='<div class="row"><h2>Review faces</h2><span class="count"><b>6 / 6</b> scanned</span></div>'+faceButtons(true)+
 '<p class="review-tip">'+(count===6?'Colors matched across all six photos. ':'')+'Tap a face to edit or rotate it.</p><div class="rule"></div><div class="reviewbody"><div class="row"><h3>Color count</h3><span class="count">25 per color</span></div><div class="tallies">'+counts+'</div>'+
 (report.ok?(n?'<div class="notice warn">'+icon('light')+'<span>Cube checks passed. Double-check the uncertain colors before solving.</span></div>':'<div class="notice ok">'+icon('verified')+'<span>All six faces pass the cube checks.</span></div>'):
 '<div class="notice warn">'+icon('alert')+'<span>'+report.errors.slice(0,2).join(' ')+'</span></div><div id="repair">'+(calibration?button('calibrate','Check suggested colors','light','btn wide'):'')+'</div>')+
 reviewButton+'</div><div class="actions">'+button('solve',state.solution?'Resume solution':'Solve cube','cube','btn primary',report.ok?'':'disabled')+'</div>';
 if(!report.ok&&!calibration&&report.counts.every(n=>n===25)&&!report.errors.some(s=>s.includes('centers.'))){
  const h=$('#repair');
  h.innerHTML='<p class="review-tip">Checking face orientation…</p>';
  run({fix:state.faces},data=>{
   if(!h.isConnected)return;
   fix=data.fix;
   h.innerHTML=fix?button('fix','Apply suggested rotations','spin','btn wide')+'<p class="review-tip">'+fix.rotations.map((r,f)=>r?labels[f]+' '+['','90° clockwise','180°','90° counterclockwise'][r]:'').filter(Boolean).join(' · ')+'</p>':'';
  });
 }
}
function endWork(){if(job){job.terminate();job=null}}
function run(data,done,progress=()=>{}){
 endWork();
 let worker;
 function inline(){
  const handle={terminate(){handle.cancelled=true}};
  job=handle;
  setTimeout(()=>{
   if(handle.cancelled)return;
   try{done(data.fix?{fix:repairOrientation(data.fix)}:{solution:solve(data.state,progress)})}
   catch(e){done({error:e.message})}
  },40);
 }
 try{
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});job=worker;
  worker.onmessage=({data:result})=>{
   if(job!==worker)return;
   if(result.status){progress(result.status);return}
   endWork();done(result);
  };
  worker.onerror=e=>{e.preventDefault();if(worker===job){endWork();inline()}};
  worker.postMessage(data);
 }catch{endWork();inline()}
}
function startSolve(){
 if(working||!report?.ok)return;
 if(state.solution){transition(2);return}
 working=true;
 const el=$('[data-action="solve"]');el.disabled=true;
 function progress(msg){el.innerHTML='<i class="spinner"></i><span></span>';el.querySelector('span').textContent=msg}
 progress('Calculating moves…');
 run({state:state.faces.flat()},data=>{
  working=false;
  if(!data.solution){toast(data.error||'Unable to solve. Check the face colors.');renderReview();return}
  const final=apply(state.faces.flat(),data.solution.moves);
  if(!final.every((v,i)=>solved[i]===v)){toast('Could not verify these moves. Check the scan.');renderReview();return}
  state.solution=data.solution;state.index=0;transition(2);
 },progress);
}
function notation(m){return turns[m].token.replace("'",'′')}
function describe(m){
 const {depth,f,num}=turns[m],half=num===2;
 const dir=num===1?'clockwise':'counterclockwise',angle=half?'180°':'90° '+dir;
 const name=labels[f].toLowerCase();
 if(f===2||f===5){
  const which=depth===0?'the '+name+' face':depth===1?'only the second layer from the '+name:'only the middle layer';
  return 'Turn '+which+' '+angle+(f===5?', as seen from behind.':', as seen from the front.');
 }
 const vert=f===1||f===4,part=vert?'column':'row';
 const which=depth===0?(f===1||f===4?name+'most':name)+' '+part:depth===1?'second '+part+' from the '+name:'middle '+part;
 const direction=(num===1?['left','up','','right','down']:['right','down','','left','up'])[f];
 return half?'Turn only the '+which+' 180°.':'Move only the '+which+' '+direction+' by a quarter turn.';
}
function stepAt(i){
 const a=state.solution.stages;
 return a.filter(x=>x.start<=i).at(-1)?.name||'Solution';
}
function renderPlayer(){
 const {moves}=state.solution,i=state.index,n=moves.length,m=moves[i];
 const s=apply(state.faces.flat(),moves.slice(0,i));
 view.highlight=highlight;view.set(s,m??-1);
 $('#layer-toggle').innerHTML=i<n?button('highlight',highlight?'Layer on':'Layer off','layers','ghost layer','aria-pressed="'+highlight+'"'):'';
 if(i>=n){
  pause();
  panel.innerHTML='<div class="finished"><span>'+icon('check',46)+'</span><h2>'+(n?'Cube solved':'Already solved')+'</h2><p>'+(n?'You reached the end of all '+n+' moves.':'All 150 stickers are in place. No turns needed.')+'</p></div><div class="actions">'+button('restart','Solve another cube','reset','btn primary')+(n?'<div class="buttons">'+button('prev','Previous','previous')+button('sequence','All moves','list')+'</div>':button('review','Review faces','grid'))+'</div>';
  return;
 }
 panel.innerHTML='<div class="row"><h2>Solution</h2><span class="count">Move <b>'+(i+1)+' / '+n+'</b></span></div>'+
 '<input id="scrub" type="range" aria-label="Completed moves" min="0" max="'+n+'" value="'+i+'" style="--at:'+100*i/n+'%">'+
 '<div class="playerhead">'+icon('cube',19)+'<span>'+(i===0?'Start with green in front and white on top.':'Keep the original grip as the layers turn.')+'</span></div>'+
 '<div class="movebody"><div class="moveline"><strong class="move">'+notation(m)+'</strong><div><span class="stage">'+stepAt(i)+'</span><h3>'+['Outer face','Inner layer','Middle layer'][turns[m].depth]+'</h3></div></div><p>'+describe(m)+'</p></div>'+
 '<div class="actions"><div class="buttons playback">'+button('prev','Previous','previous','btn',i?'':'disabled')+
 button('play','',playing?'pause':'play','btn play','aria-label="'+(playing?'Pause':'Play')+'" title="'+(playing?'Pause':'Play')+'"')+
 button('next','Next','next','btn primary')+'</div>'+
 '<div class="row">'+button('sequence','All moves','list','flat')+button('speed','Auto · '+(delay/1000).toFixed(1)+'s','','flat')+'</div></div>';
 $('#scrub').oninput=e=>{pause();if(!animating)jump(+e.target.value,false)};
 $('#scrub').onchange=e=>{if(!animating)jump(+e.target.value)};
}
function jump(i,rerender=true){
 if(animating||state.step!==2)return;
 pause();state.index=i;persist();
 if(rerender)renderPlayer();
 else{
  const rangeEl=$('#scrub'),moves=state.solution.moves;
  rangeEl.style.setProperty('--at',100*i/moves.length+'%');
  $('.count b').textContent=Math.min(i+1,moves.length)+' / '+moves.length;
  view.set(apply(state.faces.flat(),moves.slice(0,i)),moves[i]??-1);
 }
}
function pause(){
 playing=false;clearTimeout(playTimer);
 const el=$('[data-action="play"]');if(el){el.innerHTML=icon('play');el.title='Play';el.setAttribute('aria-label','Play')}
}
function play(){
 if(playing){pause();return}
 if(animating)return;
 playing=true;renderPlayer();playTimer=setTimeout(()=>advance(1,true),550);
}
async function advance(d,auto=false){
 if(animating||state.step!==2)return;
 if(!auto)pause();
 const moves=state.solution.moves,i=state.index;
 if(i+d<0||i+d>moves.length)return;
 const m=d===1?moves[i]:inv(moves[i-1]);
 animating=true;
 const r=$('#scrub');if(r)r.disabled=true;
 const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?1:turns[m].num===2?680:500;
 await view.animate(m,duration);
 animating=false;state.index+=d;persist();renderPlayer();
 if(playing)playTimer=setTimeout(()=>advance(1,true),Math.max(550,delay-duration));
}
function sequence(){
 pause();
 const {moves,stages}=state.solution;
 const sections=stages.map((s,j)=>'<h3>'+s.name+'</h3><div class="movegrid">'+moves.slice(s.start,stages[j+1]?.start||moves.length).map((m,k)=>{
  const i=s.start+k;
  return '<button data-action="goto" data-value="'+i+'" class="'+(i===state.index?'active':i<state.index?'past':'')+'"><small>'+(i+1)+'</small>'+notation(m)+'</button>'
 }).join('')+'</div>').join('');
 modal('sequence','All '+moves.length+' moves','<p>Tap a move to jump to it. A leading number selects a single layer. A trailing 2 means a half turn.</p>'+button('copy','Copy moves','copy','btn wide spaced')+sections);
 const current=$('.movegrid .active');if(current)current.scrollIntoView({block:'nearest'});
}
async function copyMoves(){
 const text=format(state.solution.moves);
 try{
  await navigator.clipboard.writeText(text);$('[data-action="copy"]').innerHTML=icon('check')+'Copied';
 }catch{
  const box=document.createElement('textarea');box.value=text;box.readOnly=true;
  $('[data-action="copy"]').replaceWith(box);box.focus();box.select()
 }
}
function expand(){
 pause();const big=preview.classList.toggle('expanded');
 const el=$('#expand');el.innerHTML=icon(big?'shrink':'expand');
 el.title=big?'Exit expanded view':'Expand preview';el.setAttribute('aria-label',el.title);
 $('.nav').inert=big;$('.mainhead').inert=big;panel.inert=big;$('footer').inert=big;
}
const events={
 'theme':()=>{const dark=document.documentElement.dataset.theme!=='dark';theme(dark);write('cf-theme',dark?'dark':'light')},
 'phone':phone,'guide':guide,'reset-view':resetView,'expand':expand,'face':faceChoice,'sample':loadSample,
 'step':i=>{if(i===0||i===1&&state.faces.every(Boolean)||i===2&&state.solution)transition(i)},
 'restart':newCube,'clear':clearState,'close':close,'camera':openCamera,'file':()=>choose('#upload'),
 'capture-file':()=>choose('#capture'),'snap':snap,'read':()=>readPhoto(false),'quick-save':()=>readPhoto(true),
 'manual':()=>{stopStream();editFace()},'save-face':commitFace,'rescan':()=>{close();transition(0)},
 'ink':c=>{editor.ink=c;refreshEdit()},'fill':fill,'spin':spin,'undo':undo,
 'uncertain':reviewReadings,'reading':selectReading,'confirm-readings':confirmReadings,'calibrate':calibrationDialog,'accept-colors':acceptColors,'review':()=>transition(1),'fix':()=>{if(fix){state.faces=fix.faces;
 for(const key of ['samples','locks'])state[key]=state[key].map((a,i)=>a?rotateFace(a,fix.rotations[i]):null);
 state.uncertain=state.uncertain.map((a,f)=>rotateFace(range(25),fix.rotations[f]).flatMap((from,i)=>a.includes(from)?[i]:[]));
 state.index=0;state.solution=null;transition(1);toast('Face directions updated. Check the preview.')}},'solve':startSolve,
 'prev':()=>advance(-1),'next':()=>advance(1),'play':play,'sequence':sequence,'copy':copyMoves,
 'goto':i=>{close();jump(i)},'speed':()=>{delay=delay===2200?3500:delay===3500?5000:delay===5000?1300:2200;renderPlayer()},
 'highlight':()=>{highlight=!highlight;renderPlayer()}
};
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;
 const a=el.dataset.action;
 if(animating&&a!=='play'&&a!=='expand')return;
 events[a]?.(+el.dataset.value);
});
document.addEventListener('keydown',e=>{
 if(dialog.open)return;
 if(e.key==='Escape'&&preview.classList.contains('expanded')){expand();return}
 if(state.step!==2||e.target.matches('input,canvas,button'))return;
 if(e.key==='ArrowRight')advance(1);
 if(e.key==='ArrowLeft')advance(-1);
 if(e.key===' '&&state.index<state.solution.moves.length){e.preventDefault();play()}
});
render(true);
