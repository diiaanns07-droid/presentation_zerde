
let stayOn=null,wakePending=false
async function screenAwake(){
 if(!navigator.wakeLock||document.hidden||stayOn||wakePending||!started||autoDone)return
 try{
 wakePending=true
 const lock=await navigator.wakeLock.request('screen')
 if(!started||autoDone){lock.release().catch(()=>{});return}
 stayOn=lock;lock.addEventListener('release',()=>{if(stayOn===lock)stayOn=null})
 }catch{}finally{wakePending=false}
}
function allowSleep(){if(stayOn){stayOn.release().catch(()=>{});stayOn=null}}
document.addEventListener('visibilitychange',screenAwake)
const foyer=document.createElement('aside')
foyer.id='lobby'
foyer.style.backgroundImage='url("'+media.room+'")'
foyer.innerHTML='<div class="screen"><div class="foyercontrols">'+
 '<div class="stationline">'+(variant==='host'?'НОВОГОДНИЙ ЭФИР':variant==='cat'?'СПЕЦВЫПУСК  /  ВЕДЁТ МАНДАРИН':'ПРЯМОЙ ЭФИР  /  С ОЗВУЧКОЙ')+'</div>'+
 '<div class="logotype">ZERDE<em>TV</em></div>'+
 '<div class="welcome">'+(variant==='host'?'В главных ролях <i>мы с вами</i>':variant==='cat'?'Кто пустил <i>кота в эфир?</i>':'Всё готово. <i>Играют все!</i>')+'</div>'+
 '<button class="launch">▶ &nbsp; Начать показ <span>'+minsec(total)+'</span></button>'+
 '<div class="preset"><button id="promptkey"><b>P</b> Суфлёр</button><button id="audio-check">Проверить звук</button><button id="viewkey"><b>F</b> На весь экран</button></div>'+
 '<div class="foyerkeys">Пробел — пауза  &nbsp; · &nbsp;  − / + громкость'+(variant==='host'?'':'  &nbsp; · &nbsp;  K — субтитры')+'</div></div><div class="scan"></div></div><div class="lobbyglow"></div><i class="winterlock"></i>'
stage.appendChild(foyer)
if(variant==='cat')foyer.insertAdjacentHTML('beforeend',zMascot('mascot',4))
if(variant!=='host')foyer.querySelector('#promptkey').style.display='none'
foyer.querySelector('#audio-check').onclick=e=>{e.currentTarget.blur();NightSound.check()}
foyer.addEventListener('pointerdown',e=>e.stopPropagation())
foyer.addEventListener('pointerup',e=>e.stopPropagation())
foyer.querySelector('#promptkey').onclick=e=>{e.currentTarget.blur();present()}
foyer.querySelector('#viewkey').onclick=e=>{e.currentTarget.blur();foyer.hidden=true;full()}
foyer.querySelector('.launch').onclick=e=>{e.currentTarget.blur();start()}
document.title='Зерде TV · Новогодний эфир'
// Warm the winter village before the live clock starts. The initial WebGL compile can take a second on software renderers.
function readyGlobe(){if(!started)ZGlobe.prepare(document.querySelector('.globe3d'))}
readyGlobe()

