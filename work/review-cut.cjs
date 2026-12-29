'use strict';
// Read-only. node work/review-cut.cjs [both|air|cat|path/to/capture.air.json ...] [--test] [--all|--json]
// No browser, media files, subprocesses or network. Only a matching .qa.json can
// attest to decoded audio. Never borrow observations from a separate play-*.json.
const fs=require('node:fs'),path=require('node:path');
const num=Number.isFinite,round=x=>Math.round(x*1000)/1000,ms=x=>Math.round(1000*x);
const maxAbs=a=>a.length?Math.max(...a.map(Math.abs)):null;
const stamp=t=>{const n=Math.round(Math.max(0,t)*10);return String(Math.floor(n/600)).padStart(2,'0')+':'+String(Math.floor(n/10)%60).padStart(2,'0')+'.'+n%10};
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
function audit(r,script,qa){
  const fail=[],review=[],notes=[],v=r.variant,sec=r.seconds,fps=r.fps,sr=r.sr;
  const check=(ok,msg)=>{if(!ok)fail.push(msg)};
  if(!['air','cat'].includes(v)||![sec,fps,sr].every(n=>num(n)&&n>0)||!Array.isArray(r.scenes))
    throw Error('Нужен итоговый JSON захвата с variant, seconds, fps, sr, scenes');
  const test=r.mode==='--test',ids=new Set();let total=0;
  const plan=script.map((s,i)=>{
    if(!Number.isInteger(s.id)||ids.has(s.id)||!num(s.len)||s.len<=0)throw Error('Ошибочная сцена сценария '+(i+1));
    ids.add(s.id);const start=total;total+=s.len;
    return {id:s.id,n:i+1,start,end:total,voice:s.voice||[]};
  });
  const take=plan.filter(s=>!test||s.start<sec-.0005),byId=new Map(take.map(x=>[x.id,x]));
  const clamp=t=>Math.max(0,Math.min(sec,t)),at=t=>take.find(s=>s.end>t)||take.at(-1);
  check(total===r.fullLength&&(test?sec<=total:Math.abs(total-sec)<.001),'Длина версии расходится со сценарием '+total+' с');
  const first=r.start?.first||{},streams=r.streams||[];
  const video=streams.find(x=>x.codec_name==='h264'),audio=streams.find(x=>x.codec_name==='aac');
  const samples=Math.round(sec*sr),frames=Math.round(sec*fps);
  check(r.videoN===frames&&+video?.nb_frames===frames,'Несовпадение числа кадров H.264, ожидалось '+frames);
  check(r.audioN===samples,'Несовпадение числа сэмплов PCM на канал, ожидалось '+samples);
  check(!!video&&video.width===r.width&&video.height===r.height&&video.width>=1280&&video.height>=720,'Нет требуемого видео H.264');
  check(!!audio&&+audio.sample_rate===sr&&audio.channels===2,'Нет требуемого стереопотока AAC');
  const [n,d]=String(video?.r_frame_rate).split('/').map(Number);
  check(Math.abs(n/d-fps)<.001,'Частота кадров расходится с заголовком');
  const avMs=video&&audio?ms(+video.duration-audio.duration):null;
  check([video,audio].every(x=>x&&Math.abs(+x.start_time)<=.03&&Math.abs(+x.duration-sec)<=.03)&&Math.abs(avMs)<=30,
        'Старт или длительность потоков расходятся более чем на 30 мс');
  check(first.started===true&&first.paused===false&&first.mode==='running'&&first.scene===plan[0]?.id,'Старт в неверном состоянии');
  check(![first,r,...r.scenes].some(x=>x.muted===true||x.volume===0),'Отмечено выключение звука или нулевая громкость страницы');
  if(first.muted!==false||!(first.volume>0))notes.push('Положительная громкость на старте не подтверждена');
  for(const k of ['errors','decodeErrors'])if(r[k]?.length||Number(r[k])>0)fail.push(k+' в отчёте захвата');
  const stalls=Array.isArray(r.stalls)?r.stalls:[],seen=new Map();let last=-1,prevAudio=-1;
  for(const row of r.scenes){
    // The capture polls for another ~0.32 s to flush PCM. Ignore a transition
    // just outside a test cut, e.g. 35.0 s on the boundary of the globe scene.
    const s=byId.get(row.orig);
    if(!s&&test&&row.audio>=sec-.08&&row.audio<=sec+1&&row.orig===plan[take.length]?.id)continue;
    if(!s){fail.push('Неожиданная сцена #'+row.orig);continue}
    if(seen.has(row.orig)){fail.push('Повтор #'+row.orig);continue}
    if(s.n<=last)fail.push('Неверная очередность у #'+row.orig);
    last=s.n;
    if(![row.wall,row.audio,row.position].every(num)||row.audio<=prevAudio){
      fail.push('Некорректное время #'+row.orig);continue
    }
    prevAudio=row.audio;seen.set(row.orig,row);
  }
  const rows=take.map(s=>{
    const p=seen.get(s.id),end=clamp(s.end),out={n:s.n,id:s.id,plan:s.start,len:round(end-s.start)};
    if(!p){
      const blind=stalls.some(x=>x.wall-x.delay<=s.start+.1&&x.wall>=end-.1);
      const shortTail=test&&end-s.start<.65;
      (blind||shortTail?review:fail).push(stamp(s.start)+' #'+s.id+(blind||shortTail?' могла попасть между опросами':' отсутствует в журнале'));
      return out;
    }
    // A scene record is a first observation, not the moment of the transition.
    // position is the absolute show clock. Subtract elapsed scene time from
    // audio to estimate the corresponding boundary in the encoded timeline.
    const delta=p.audio-p.position,local=p.position-s.start;
    if(local<-.08||p.position>s.end+.1)fail.push('Позиция за пределами #'+s.id);
    if(local>.65)review.push(stamp(p.audio)+' #'+s.id+' впервые замечена через '+round(local)+' с');
    if(Math.abs(delta)>.12)review.push(stamp(p.audio)+' #'+s.id+' сдвиг часов '+ms(delta)+' мс');
    return {...out,start:s.n===1?0:round(s.start+delta),pollMs:ms(local),skewMs:ms(delta)};
  });
  for(const [i,row] of rows.entries()){
    const end=i===rows.length-1?sec:rows[i+1].start;
    if(!num(row.start)||!num(end))continue;
    row.duration=round(end-row.start);row.deltaMs=ms(row.duration-row.len);
    if(Math.abs(row.deltaMs)>200)review.push(stamp(row.plan)+' #'+row.id+' оценка длительности отличается на '+row.deltaMs+' мс');
  }
  if(r.maxSceneSlipMs>160)review.push('Пиковый сдвиг сцены и аудио '+Math.round(r.maxSceneSlipMs)+' мс');
  if(r.maxSceneSlipMs==null)notes.push('Нет непрерывного замера сдвига, известны только опросы при смене сцен');
  if(!Array.isArray(r.stalls))notes.push('В этой версии журнала задержки опроса не фиксировались');
  // Each periods row ENDS a ~5 s interval in wall-clock time. The encoder
  // commits up to audioTime - 0.24 s. Convert to approximate playback time.
  let from=0;
  const windows=(r.periods||[]).map(([wall,raw,kept,offset])=>{
    const to=clamp(wall+offset/1000-.24),w={from:round(from),to:round(to),raw,kept,id:at((from+to)/2)?.id,wall,offset};
    from=to;return w;
  });
  if(!windows.length||windows.some(w=>![w.raw,w.kept,w.from,w.to].every(num)||w.kept<0||w.raw<0||w.from>=w.to))
    review.push('Нет корректных интервалов частоты обновления');
  if(sec-from>6)review.push('Нет статистики кадров за последние '+round(sec-from)+' с');
  const slow=stalls.map(s=>{
    const w=windows.find(w=>w.wall>=s.wall)||windows.at(-1);
    const to=clamp(s.wall+(w?.offset||0)/1000);
    return {from:round(clamp(to-s.delay)),to:round(to),id:s.orig,delay:s.delay};
  }).sort((a,b)=>b.delay-a.delay);
  if(slow.length)review.push('Задержек опроса свыше 650 мс — '+slow.length+'. Максимум '+slow[0].delay+' с в '+stamp(slow[0].from));
  // Low input FPS can simply mean a still title. Isolate high input/low
  // retained windows and dips between two busy periods for visual inspection.
  const candidates=windows.filter((w,i)=>w.raw>=fps*.8||
    (windows[i-1]?.kept>fps*.8&&windows[i+1]?.kept>fps*.8));
  const worst=[...candidates].sort((a,b)=>a.kept-b.kept).slice(0,3);
  const quiet=windows.filter(w=>!candidates.includes(w)&&w.kept<fps*.4);
  if(worst[0]?.kept<fps*.6)review.push('Мало обновлений в активном интервале '+stamp(worst[0].from)+' — проверить глазами');
  const spot=[...new Set([0,1,2,at(sec/2)?.n-1,take.length-2,take.length-1])].sort((a,b)=>a-b)
    .map(i=>take[i]).filter(s=>s&&s.start<sec).map(s=>({
      id:s.id,at:round(clamp(s.start+Math.min(2,(clamp(s.end)-s.start)/2))),text:s.voice?.[0]?.text?.slice(0,30)||''
    }));
  if(take.length)spot.push({id:at(sec-.5).id,at:round(clamp(sec-.5)),text:'за полсекунды до конца записи'});
  const speech=take.flatMap(s=>s.voice.filter(c=>!c.cue).map(c=>({t:s.start+c.at,text:c.text}))).filter(c=>c.t+1.3<=sec);
  let sound={tested:0,possible:speech.length};
  if(qa&&(qa.variant!==v||qa.duration!==sec||qa.retained!==r.retainedFps||JSON.stringify(qa.periods)!==JSON.stringify(r.periods))){
    review.push('Соседний QA относится к другому прогону и исключён');qa=null;
  }
  if(qa){
    const levels=String(qa.level||''),lufs=levels.match(/\bI:\s*([-\d.]+)\s*LUFS/i)?.[1],peak=levels.match(/Peak:\s*([-\d.inf]+)\s*dBFS/i)?.[1];
    if(peak?.toLowerCase()==='-inf')fail.push('QA обнаружил полную тишину');
    else if(lufs!=null&&+lufs< -45)review.push('Очень тихая дорожка по QA');
    if(qa.decodeErrors?.length||Number(qa.decodeErrors)>0)fail.push('QA сообщает об ошибках декодирования');
    const delays=[],checked=new Set();
    for(const x of qa.voice||[]){
      const cue=speech.find(c=>Math.abs(c.t-x.t)<.005&&c.text?.startsWith(x.text));
      if(!cue||checked.has(cue)){review.push('Несопоставимая реплика QA в '+stamp(x.t));continue}
      checked.add(cue);
      if(!num(x.similarity)||x.similarity<.7||!num(x.delayMs))review.push(stamp(x.t)+' слабое совпадение речи, требуется прослушивание');
      else{delays.push(x.delayMs);if(Math.abs(x.delayMs)>100)review.push(stamp(x.t)+' реплика смещена на '+x.delayMs+' мс')}
    }
    sound={...sound,tested:checked.size,matched:delays.length,maxDelayMs:maxAbs(delays),lufs,peak};
  }
  if(!sound.tested)notes.push('Сигнал и декодирование не проверены. Заголовок AAC и счётчик PCM не исключают тишину');
  else notes.push('QA проверяет фрагменты речи. Непроверенные места и декодирование всего файла остаются неизвестны');
  const code=fail.length?2:review.length?1:0;
  return {code,status:['СТАТИСТИКА В НОРМЕ','ПРОВЕРИТЬ','ОШИБКА'][code],v,test,sec,total,found:seen.size,expected:take.length,rows,
    maxDeltaMs:maxAbs(rows.map(x=>x.deltaMs).filter(num)),maxPhaseMs:maxAbs(rows.map(x=>x.skewMs).filter(num)),avMs,frames,
    corrections:r.corrections,slow,worst,quietCount:quiet.length,spot,sound,fail,review,notes};
}
function print(x,all){
  const s=x.sound;
  console.log('\n'+x.v+' · '+x.status+' · '+(x.test?'проба ':'')+stamp(x.sec)+' / '+stamp(x.total)+' · сцен '+x.found+'/'+x.expected);
  console.log('Оценка отклонения длительности до '+(x.maxDeltaMs??'—')+' мс, при входе до '+(x.maxPhaseMs??'—')+' мс. Разность длин видео и аудио '+(x.avMs??'—')+' мс. Коррекций '+(x.corrections??'—'));
  if(s.tested)console.log('QA речи '+s.matched+' совпадений из '+s.tested+' замеров на '+s.possible+' реплик. До '+(s.maxDelayMs??'—')+' мс. '+(s.lufs??'—')+' LUFS');
  for(const msg of [...x.fail,...x.review,...x.notes])console.log('  '+msg);
  for(const w of x.slow.slice(0,3))console.log('  Задержка опроса ~'+stamp(w.from)+'–'+stamp(w.to)+' #'+w.id);
  console.log('Где движение может прерываться. Отдельно исключено интервалов с возможной статикой — '+x.quietCount);
  for(const w of x.worst)console.log('  '+stamp(w.from)+'–'+stamp(w.to)+' #'+w.id+' · '+w.kept.toFixed(1)+' обновл./с при '+w.raw.toFixed(1)+' входящих');
  console.log('Просмотр · '+x.spot.map(p=>stamp(p.at)+' #'+p.id).join('  '));
  if(all)console.table(x.rows);
}
function main(argv){
  const input=argv.filter(a=>!a.startsWith('--')),tests=argv.includes('--test'),json=argv.includes('--json');
  const files=(input.length?input:['both']).flatMap(a=>a==='both'?['air','cat']:[a])
    .map(a=>['air','cat'].includes(a)?path.join(__dirname,'capture.'+a+(tests?'.test':'')+'.json'):path.resolve(a));
  const out=files.map(file=>{
    try{
      if(!file.endsWith('.json'))throw Error('Ожидается путь к JSON');
      const r=read(file),qa=file.replace(/\.json$/,'.qa.json');
      if(!['air','cat'].includes(r.variant))throw Error('Неизвестная версия');
      const named=path.basename(file).match(/\.(air|cat)(?:\.test)?\.json$/);
      if(named&&named[1]!==r.variant)throw Error('Версия внутри JSON отличается от имени файла');
      const x=audit(r,read(path.join(__dirname,r.variant+'-script.json')),fs.existsSync(qa)?read(qa):null);
      if(!json)print(x,argv.includes('--all'));
      return {file,...x};
    }catch(e){if(!json)console.error(file+' · НЕТ ДАННЫХ · '+e.message);return {file,code:2,error:e.message}}
  });
  if(json)console.log(JSON.stringify(out,null,2));
  process.exitCode=Math.max(...out.map(x=>x.code));
}
module.exports={audit};
if(require.main===module)main(process.argv.slice(2));
