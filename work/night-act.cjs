'use strict'
const fs=require('fs')
function plan(variant='host'){
 const data=structuredClone(require('./tv-act.cjs')), original=data.slides
 let cues=require('./director.cjs')(original,require('./voice.cjs')(original))
 const scenes=[0,4,6,2,3,1,5,...original.map((_,j)=>j).slice(7)]
 let ids=scenes
 if(variant==='air'){cues=require('./air-lines.cjs')(original,cues);ids=ids.filter(i=>!original[i].bonus)}
 if(variant==='cat'){const v=require('./cat-lines.cjs')(original,cues);cues=v.voice;ids=v.ids}
 const shots=[
 ['Гость без приглашения','Проверьте первый ряд.','Свой оливье он принёс.','P30',[[0,'Два фото. Кто пробрался на корпоратив без приглашения?'],[6,'Нашли? Показывайте!'],[11,'Знакомьтесь. Это Мандарин!'],[15,'Пришёл со своим оливье.']]],
 ['Проверка качества','За столом стало теснее.','Печенье проверено. Было свежим.','P27',[[0,'Пока мы знакомились, со стола что-то пропало.'],[6,'Где наш новый сотрудник?'],[11,'Ищите угощение!'],[15,'Ага! Так вот кто у нас проверяет качество.'],[20,'Печенье прошло проверку!']]],
 ['Свобода','Где кончается газон?','В Нью-Йорк. Без переноски.','P01',[[0,'Кот взял отгул. И уже в другой стране.'],[6,'Найдите Мандарина на фотографии!'],[13,'Покажите соседям, где он.'],[19,'Да тут две Статуи Свободы!'],[24,'Мандарин за свободу от переноски.']]],
 ['Букет с характером','Что подарили имениннице?','Букет мурчит.','P31',[[0,'Этот кадр проверяли три раза. Мандарин где-то здесь.'],[7,'Нашли? Пока не говорите соседям.'],[15,'Есть одна деталь. Она умеет мурчать.'],[21,'Показывайте!'],[24,'Да он в букете!'],[28,'Интересно, его тоже поливали по понедельникам?']]],
 ['Портрет года','Поищите фотографию на фотографии.','Сотрудник месяца!','P03',[[0,'Последний уровень. Тут нужен самый зоркий человек за столом.'],[8,'Мандарин уже освоился. Куда его поставили?'],[15,'Да, поставили. Это была подсказка.'],[22,'Найдите фотографию внутри фотографии.'],[27,'Капитаны, ваш ответ?'],[31,'В рамке на столике!'],[35,'Первый рабочий день. И уже сотрудник месяца.']]]
 ]
 shots.forEach(([name,hint,label,key,lines],j)=>{
   const s=original[24+j]
   if(variant==='cat'&&j===4)label='Кандидат месяца!'
   Object.assign(s,{name:'Где Мандарин? · '+(j+1)+' · '+name,hint,label,shot:key,then:label,t:s.steps[0]-1,line:lines[0][1],action:'Показывайте на экране, где спрятался кот. H даёт подсказку, стрелка вправо открывает ответ.'})
   if(variant!=='cat')cues[24+j]=lines.map(([at,text])=>({at,text,cue:false}))
 })
 let sec=0,extra=0
 const slides=[],voice=[]
 function push(s,orig,lines){
   s.orig=orig;s.sec=sec;s.full=sec+extra
   if(s.bonus)extra+=s.len;else sec+=s.len
   slides.push(s);voice.push(variant==='host'?lines:lines.filter(x=>!x.cue))
 }
 for(const i of ids){
   const s=original[i];push(s,i,cues[i])
   if(i===19)structuredClone(require('./forkgame.cjs')).forEach(({name,voice:v},j)=>{
     if(variant!=='host'&&j===1)v.find(x=>x.at===16).text='А запись-то идёт!'
     if(variant==='cat'&&j===2)v.find(x=>x.at===17).text='А я искал рыбу!'
     push({name,part:s.part,block:s.block,type:'forkgame',k:j+1,bg:'stage',len:20,bonus:false,line:v[0].text,action:'Голосуйте одним или двумя пальцами. На 13-й секунде откроется ответ.'},80+j,v)
   })
   if(i===23){const v=structuredClone(require('./pulse-lines.cjs'));if(variant==='cat')v[1].text='Лапы готовы? Слушаем!'
    push({name:'Битва столов',part:s.part,block:'Ритм-баттл',type:'pulse',bg:'stage',len:54,bonus:false,line:v[0].text,action:'Слушайте ритм и отбивайте его вместе с залом. Игра идёт сама.'},83,v)}
 }
 if(variant!=='cat'&&sec!==1800)throw Error('wrong timing '+sec)
 const jumps=(variant==='cat'?[0,6,7,19,39,24,44,61,67]:[0,6,7,24,29,33,40,61,67]).map(i=>{let ix=slides.findIndex(s=>s.orig===i);return ix>=0?ix:slides.findIndex(s=>s.orig>=i&&s.orig<75)})
 return {slides,voice,variant,jumps,chapters:data.chapters,total:sec,extra}
}
if(require.main===module)for(const name of ['host','air','cat']){
 const {slides,voice,total,extra}=plan(name)
 console.log(name,slides.length,total,extra)
 fs.writeFileSync('work/'+name+'-script.json',JSON.stringify(slides.map(({orig,len},i)=>({id:orig,len,voice:voice[i]})),null,1))
}
module.exports=plan
