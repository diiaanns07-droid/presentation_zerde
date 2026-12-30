const fs=require('fs'),{createCanvas,loadImage}=require('@napi-rs/canvas'),theatre=require('./direct.js'),s=require('./story.cjs')
;(async()=>{
 const cv=createCanvas(3840,2160),a={},q=s.at(-1)
 for(let k of q.b.at(-1).pic.split(' '))a[k]=await loadImage('work/img/'+k+'.jpg')
 theatre(cv,a,createCanvas).draw(q,q.len)
 fs.writeFileSync('outputs/Zerde_Album.jpg',cv.toBuffer('image/jpeg',97))
 await require('sharp')('outputs/Zerde_Album.jpg').resize(1000).toFile('work/card.jpg')
})()
