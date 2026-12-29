// Builds a small, fully offline channel selector. Run after tv.cjs.
const fs=require('fs')
const src=(f,m)=>'data:image/'+m+';base64,'+fs.readFileSync('work/'+f).toString('base64')
const schedule=[
 ['Zerde_Air_2026.html','Прямой эфир','Ведущая озвучит всё шоу. Зал играет с места.','30:00'],
 ['Zerde_Mandarin_2026.html','Кто пустил кота в эфир?','Мандарин ведёт свой первый корпоратив.','18:44'],
 ['Zerde_Show_2026.html','Слово Диасу','Вы читаете с суфлёра. Сцены сменяются сами.','30:00'],
 ['Zerde_Detective.html','Отдел находок','Игра на бис. Пять новых загадок с фотографиями.','03:00']
]
const menu=schedule.map(([link,h,p,time],j)=>'<a class="spot" href="'+link+'"><span class="cut">'+(j===3?'✦':'0'+(j+1))+'</span><span><b>'+h+'</b><small>'+p+'</small></span><time>'+time+'</time><em>▶</em></a>').join('')
const template=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Зерде TV · Программа вечера</title>
<style>*{box-sizing:border-box}body{background:#0c1715;color:#fff3dc;margin:0;min-height:100svh;font:clamp(15px,1.13vw,23px)/1.37 'Segoe UI',Arial,sans-serif;display:grid;align-items:center}
body:before{content:"";position:fixed;inset:0;z-index:-4;background:url('${src('art-room.jpg','jpeg')}') center/cover;filter:blur(3px) brightness(.68)}
body:after{content:"";position:fixed;inset:0;z-index:-2;background:linear-gradient(90deg,#031512f7 0%,#091d18ee 32%,#061612da 56%,#0714101f 80%),linear-gradient(0deg,#0a0e09cf,transparent 35%)}
aside{position:fixed;z-index:-1;width:min(47vw,69vh);height:auto;aspect-ratio:3/4;right:-.8vw;bottom:-7vh;background:url('${src('art-king.webp','webp')}') center/contain no-repeat;filter:drop-shadow(-.5rem .5rem 1.2rem #160c02a1);transform-origin:50% 100%;animation:enter .9s cubic-bezier(.15,.7,.3,1) both}
@keyframes enter{from{translate:0 48%;rotate:7deg;opacity:0}to{translate:0;opacity:1}}
main{padding:3.3vh 0 3vh clamp(26px,6.2vw,124px);max-width:64vw}
header{display:flex;align-items:center;gap:1.45em;color:#ffe8b6}header strong{font:bold 1.42em Georgia;letter-spacing:-.04em;color:#ffd790}header em{display:inline-block;padding:.11em .28em;background:#912d26;transform:rotate(5deg);border:.045em solid #f0b45e;line-height:1;color:#fff0c6;font-size:.87em;box-shadow:0 2px 6px #0002;border-radius:.22em}header span{font-size:.85em;letter-spacing:.17em;text-transform:uppercase}
h1{font:normal clamp(45px,5.7vw,126px)/1.03 Georgia,serif;letter-spacing:-.047em;margin:.36em 0 .34em;text-wrap:balance}h1 i{color:#ffcf82}nav{width:min(53vw,75rem)}a{text-decoration:none;color:inherit}a:focus-visible{outline:3px solid #ffe7ba;outline-offset:.26em}.spot{display:grid;grid-template-columns:1.92em auto min-content 1.35em;align-items:center;gap:1.18em;padding:1em .78em 1.04em .13em;border-top:1px solid #edca864d;transition:background .2s}
.spot:last-child{border-bottom:1px solid #edca864d}.spot:hover,.spot:focus-visible{background:linear-gradient(90deg,#fbc98010,#e5993a23,transparent)}.spot b{display:block;font:normal 1.86em Georgia;letter-spacing:-.025em;line-height:1.18}.spot:hover b{color:#ffdb94}small{display:block;color:#cedacf;margin-top:.36em;font-size:1.01em}.spot .cut{font-size:.93em;letter-spacing:.1em;color:#f2ce86}time{font:500 1.12em 'Segoe UI',sans-serif;font-variant-numeric:tabular-nums;color:#fedc9f}nav em{font:normal 1.1em sans-serif;text-align:right;color:#ffe2a5;transition:transform .2s}.spot:hover em{transform:translateX(6px)}footer{margin-top:2em;display:flex;flex-wrap:wrap;gap:1.4em;align-items:center}footer a{color:#fddda8;border-bottom:1px solid #ebc78875;padding:.18em 0}footer a:hover{color:white}
@media(min-aspect-ratio:6/5) and (max-height:760px){body{font-size:clamp(12px,2.06vh,15px)}main{padding-top:2vh;padding-bottom:2vh}h1{font-size:min(5.8vw,9.4vh)}.spot{padding-block:.87em}footer{margin-top:1.21em}}
@media(max-aspect-ratio:6/5){main{max-width:100%;padding:7vw}aside{top:3vw;bottom:auto;right:2vw;width:28vw;mask-image:linear-gradient(black 58%,transparent 95%);z-index:-1}body:after{background:#071a17dc}nav{width:100%}header{display:block}header span{display:block;font-size:.74em;margin-top:.9em}h1{font-size:8.45vw;max-width:71%;margin:.47em 0 .54em}h1 i{display:block}.spot{gap:.7em;grid-template-columns:auto auto min-content;font-size:clamp(13px,2vw,18px)}.spot .cut{display:none}.spot b{font-size:1.53em}footer{font-size:.89em;gap:.82em}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
dialog{padding:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:black;border:0}dialog::backdrop{background:black}dialog video{width:100%;height:100%;object-fit:contain;display:block}dialog button{position:absolute;right:2vw;top:3vh;color:#fff3da;background:#0a1818de;border:1px solid #ffe8a66e;border-radius:.65em;padding:.68em 1em;cursor:pointer;font:inherit;transition:opacity .36s}dialog.inactive button{opacity:0}dialog.inactive,dialog.inactive video{cursor:none}dialog.inactive button:hover,dialog.inactive button:focus-visible{opacity:1}
</style><body><aside></aside><main><header><strong>ZERDE <em>TV</em></strong><span>Новогодний выпуск &nbsp; • &nbsp; 2026</span></header><h1>Программа <i>вечера</i></h1>
<nav aria-label="Выберите версию">${menu}</nav>
<footer><a href="Zerde_Welcome_2026.mp4" id="hold">Сбор гостей ↻</a><a href="Zerde_TV_preview.mp4">Трейлер</a><a href="Zerde_Dias.html">Суфлёр</a><a href="Zerde_Dias.pdf">Сценарий</a><a href="Zerde_Points.pdf">Листы капитанов</a></footer>
</main><dialog id="intermission" aria-label="Сбор гостей"><video playsinline loop controls preload="none" src="Zerde_Welcome_2026.mp4"></video><button id="back">К программе &nbsp; ×</button></dialog>
<script>
const hold=document.getElementById('hold'),dialog=document.getElementById('intermission'),film=dialog.querySelector('video'),back=document.getElementById('back')
let idle=0
function move(){dialog.classList.remove('inactive');clearTimeout(idle);idle=setTimeout(()=>dialog.classList.add('inactive'),2400)}
hold.addEventListener('click',e=>{if(!dialog.showModal||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();dialog.showModal();film.focus();move();film.play().catch(()=>{})})
back.onclick=()=>dialog.close()
dialog.addEventListener('pointermove',move)
dialog.addEventListener('close',()=>{film.pause();film.currentTime=0;clearTimeout(idle);hold.focus()})
dialog.addEventListener('keydown',e=>{if(e.code==='KeyF'){e.preventDefault();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else dialog.querySelector('video').requestFullscreen?.().catch(()=>{})}})
</script></body></html>`
fs.writeFileSync('work/START.html',template)

