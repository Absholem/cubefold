import {solve,repairOrientation} from './solver.js';
self.onmessage=({data})=>{
 try{
  if(data.fix)self.postMessage({fix:repairOrientation(data.fix)});
  else self.postMessage({solution:solve(data.state,status=>self.postMessage({status}))});
 }catch(e){self.postMessage({error:e.message})}
};
