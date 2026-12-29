const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const data=require('./night-act.cjs')('host');
if(process.argv.includes('--mock')){
 data.mock=true;
 data.voice=data.slides.map(s=>{
  const a=[s.line,s.action,s.then,s.after].filter(Boolean);
  return a.map((text,i)=>({at:Math.floor(i*s.len/a.length),text,cue:i%2===1}));
 });
}
const bundled=path.resolve(process.execPath,'../../../python/python.exe');
const python=process.env.GUIDE_PYTHON || (fs.existsSync(bundled)?bundled:'python');
const run=spawnSync(python,['-X','utf8',path.join(__dirname,'guide.py')],{
 cwd:path.dirname(__dirname), input:JSON.stringify(data), encoding:'utf8', maxBuffer:2e6
});
if(run.error)throw run.error;
if(run.stdout)console.log(run.stdout.trim());
if(run.stderr)console.error(run.stderr.trim());
process.exitCode=run.status||0;

