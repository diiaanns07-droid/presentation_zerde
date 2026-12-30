const fs=require('fs'),{createCanvas,loadImage}=require('@napi-rs/canvas'),theatre=require('./direct.js'),s=require('./story.cjs')
const dir='work/img/'
;(async()=>{
 const cv=createCanvas(1600,900),a={},audit=[]
 for(let k of Object.keys(require('./dims.json')))a[k]=await loadImage(dir+k+'.jpg')
 let stage=theatre(cv,a,createCanvas)
 let frames=s.slice(0,33).flatMap((sc,i)=>sc.id==='ad'?[1,5,8,10,12,14,18,22].map(t=>[sc,t]):sc.i<4||sc.id==='five'?[[sc,sc.len]]:sc.b.map((b,j)=>[sc,(sc.b[j+1]?.at??sc.len)-1]))
 let fw=320,fh=180,cols=4,rows=5
 for(let p=0;p<frames.length;p+=cols*rows){
 let c=createCanvas(fw*cols,fh*rows),ctx=c.getContext('2d')
 for(let [ii,[sc,t]] of frames.slice(p,p+rows*cols).entries()){
 stage.draw(sc,t,null,audit)
 let x=ii%cols*fw,y=Math.floor(ii/cols)*fh
 ctx.drawImage(cv,0,0,1600,900,x,y,fw-2,fh-2)
 ctx.fillStyle='#333';ctx.fillRect(x,y,17,13);ctx.fillStyle='#fff';ctx.font='10px Arial';ctx.fillText(sc.i+1,x+1,y+10)
 }
 fs.writeFileSync('work/qa'+(p/(cols*rows))+'.jpg',c.toBuffer('image/jpeg',87))
 }
 console.log(frames.length,audit)
})()
