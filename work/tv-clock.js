const TVClock=(()=>{
let sum=0,at=0,hold=false,id=0,tasks=new Map(),h=0
const now=()=>(hold?at:performance.now())-sum
function pump(){
 h=0;if(hold)return
 const tick=now()
 for(const [idx,task] of [...tasks]){if(task.time<=tick&&tasks.delete(idx)){try{task.fn(tick)}catch(e){console.error(e)}}}
 resume()
}
function resume(){if(!hold&&!h&&tasks.size)h=requestAnimationFrame(pump)}
function delay(fn,ms=0){tasks.set(++id,{fn,time:now()+ms});resume();return id}
function stop(idx){tasks.delete(idx)}
function freeze(b){if(b===hold)return;if(b)at=performance.now();else sum+=performance.now()-at; hold=b;resume()}
return {now,delay,frame:fn=>delay(fn),stop,freeze}
})();
