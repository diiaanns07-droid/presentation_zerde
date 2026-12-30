'use strict'
// Правки к показу Codex после сверки лиц и подписей. Время `at` считается от начала своей сцены.
const beat=(at,style,pic,k='',head='',copy='',effect='')=>({at,style,pic,k,head,copy,effect})

// Новые картинки: имя в показе -> файл. Приставка art_ сама включает метку «Фотомонтаж».
exports.images={
 snowgirl:'Photos/Art/snowgirl.jpg',            // Динара, лицо из P16
 sleigh:'Photos/Art/sleigh.jpg',                // Айым, лицо из P21
 art_frostman:'Photos/Art/frostman.jpg',        // T25
 art_selfie:'Photos/Art/sol-finale-02.jpg',     // общее селфи P03, все на своих местах
 art_cake:'Photos/Art/comedy-tree-cake.jpg',    // T16 и T20
 art_door:'../work/generation/original-9.png'   // Индира, W23, прошлая генерация
}
// Убраны из показа
exports.drop=[
 'art_snowdance', // у коллеги слева в кадре осталась только рука
 'art_alps',      // лицо Жазиры в W24 слишком мелкое, сверить не с чем
 'art_hug'        // Динара здесь меньше всего похожа на P16
]
exports.scenes=list=>{
 const get=id=>list.find(s=>s.id===id)
 let s
 get('toast').b[0].pic='art_frostman'

 // Все, кого нет в других сценах, остаются в общем альбоме без имён
 s=get('all');s.b.push(beat(13.9,'grid','W09 W17 W10'));s.len=18.6

 // Под именем стоят только снимки этого человека по каталогу PROJECT/context/PEOPLE.md
 get('trips').b[1]=beat(9.4,'duo','W07 W06','Айгерим','Новый личный рекорд по доходу')
 s=get('keys')
 s.b[0]=beat(0,'portrait','W23','Индира','Вернулась из декрета','И снова ездит в командировки.')
 s.b[1]={...s.b[1],style:'beard',pic:'art_door'}
 get('passport').b[2].pic='P02 P07 W24' // Нью-Йорк, Япония, Швейцария

 s=get('swiss');s.b=s.b.filter(b=>b.pic!=='art_alps')

 // W28 снят в Берлине (тот же номер 50090), поэтому факт о Кокшетау идёт без фото
 s=get('berlin')
 s.b=[{...s.b[0],style:'stat',pic:''},{...s.b[1],at:7.6},beat(14.2,'portrait','W28','Асем','Прошла отбор на Чикагский марафон!')]

 // На W19 надпись «Salom Tashkent»: он переехал к поездке в Ташкент
 s=get('travel')
 const [car,bus,trip,lake]=s.b
 s.b=[car,bus,
  beat(12.4,'portrait','sleigh','Семь мест','Зимняя комплектация','','snap'),
  {...trip,at:17.8,style:'duo',pic:'W18 W19'},
  {...lake,at:24.6,style:'stat',pic:''}]
 s.len=31

 get('canyon').b[0].pic='snowgirl' // W10 подписан в каталоге только как группа

 s=get('seats')
 const [penguin,olivier,cookie]=s.b
 s.b=[penguin,olivier,beat(10.1,'cast','art_cake','','','','snap'),{...cookie,at:15.2}]

 list.splice(list.findIndex(x=>x.id==='five'),0,{id:'selfie',name:'Общее селфи',len:12.5,ch:'Все за одним столом',music:'home',
  b:[beat(0,'wide','P03'),beat(3.9,'wide','art_selfie','','','','snap')]})
 return list
}
// Щелчки затвора переезжают вместе с кадрами
exports.events=ev=>{
 const near=(e,page,t)=>e.page===page&&Math.abs(e.t-t)<.2
 ev=ev.filter(e=>!near(e,'swiss',5.49)&&!near(e,'seats',15.05))
 const snap=(page,t)=>ev.push({page,t,k:'snap',gain:.84})
 snap('travel',12.35);snap('seats',10.05);snap('selfie',3.85)
 return ev
}
// Движок: общее селфи показываем с макушками, метка «Фотомонтаж» не прячется за рамкой
exports.engine=[
 ["fantasy(left?727:1516,857)","fantasy(left?727:1516,886)"],
 ["{P03:.03,","{P03:.03,art_selfie:.03,"],
 ["'P28','T41','P03',","'P28','T41','P03','art_selfie',"],
 ["if(id==='toys')fantasy()","if(id==='toys'||id==='art_selfie')fantasy(1538,851)"]
]
