'use strict'
const {createCanvas,loadImage}=require('@napi-rs/canvas'),fs=require('fs'),{spawn}=require('child_process'),{once}=require('events')
const w=1600,h=900,sz=w*h,cv=createCanvas(w,h),g=cv.getContext('2d'),fps=30, len=6
let seed=8331
const rn=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const cl=x=>x<=0?0:x>=1?1:x, smooth=x=>x*x*(3-2*x), nse=Float32Array.from({length:65536},()=>rn()-.5)
function N(x,y){
 let i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j)
 let k=((j&255)<<8),s=((j+1&255)<<8)
 return (nse[k+(i&255)]*(1-a)+nse[k+(i+1&255)]*a)*(1-b)+(nse[s+(i&255)]*(1-a)+nse[s+(i+1&255)]*a)*b
}
function fb(x,y){let a=1,v=0;for(let o=0;o<7;o++){v+=a*N(x,y);let nt=x*1.644-y*1.236+5.2;y=x*1.236+y*1.644+.8;x=nt;a*=.53}return v}
const field=new Float32Array(sz),grain=new Float32Array(sz),warp=new Float32Array(sz),noise=new Float32Array(1024**2)
for(let y=0,o=0;y<1024;y++)for(let x=0;x<1024;x++,o++){
 let a=Math.min(1,x/100),b=Math.min(1,y/100)
 let v=(x,y)=>fb(x*.024,y*.016)
 noise[o]=v(x,y)*a*b+(1-a)*v(x+1024,y)*b+(1-b)*a*v(x,y+1024)+(1-b)*(1-a)*v(x+1024,y+1024)
}
let ash=[]
for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
 let d=Math.hypot((x-1442)*.91,(y-847)*1.16),z=fb(x*.006,y*.006)
 let rad=d+(145*z+39*fb(x*.042,y*.04)+7*N(x*.65,y*.65))*cl(d/175)
 let f=Math.min(rad,Math.hypot((x-1231)*1.093,(y-392)*1.13)+422+z*110,Math.hypot(x-529,(y-734)*1.27)+839+87*z)
 field[p]=f;grain[p]=rn();warp[p]=45*N(x*.01,y*.016)+12*N(x*.04,y*.055)
 if(rn()<.0011)ash.push([x,y,Math.pow(Math.max(0,f+4)/1790,.718)*5.18+.14,240+178*rn(),rn()*90-56,rn()*1.5+.28,rn()*.74+.32])
}
const tex=(x,y)=>noise[((y&1023)<<10)+(x&1023)]
function flame(t,doc,pic,im){
 let a=im.data,r=1790*Math.pow(Math.max(0,(t-.14)/5.18),1.394)-4,begin=cl(t/.25),lit=cl((t-.04)/.12),end=cl((5.6-t)*1.2)
 for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
 let off=p<<2,d=field[p]-r
 if(d>298||t<.02){a[off]=doc[off];a[off+1]=doc[off+1];a[off+2]=doc[off+2];continue}
 if(d< -244){a[off]=pic[off];a[off+1]=pic[off+1];a[off+2]=pic[off+2];continue}
 const q=grain[p],b=warp[p],turb=tex(x*.81+22*t,y*.7+t*322),sm=tex(x*1.38+b+turb*27-t*40,y*.995+t*431),jet=tex(x*2.17+b+turb*39,y*.892+t*302+sm*20)
 let base=d>0?doc:pic
 let char=cl((42+14*turb-d)/37),black=cl((21+8*sm+q*6-d)/14),fr=char*(.87+.13*q)
 let R=base[off],G=base[off+1],B=base[off+2]
 if(d>0){
 R=R*(1-fr*.42)+13*fr;G=G*(1-fr*.61);B=B*(1-fr*.83)
 R=R*(1-black)+(23+29*q)*black;G=G*(1-black)+(10+22*q)*black;B=B*(1-black)+(5+13*q)*black
 }
 let dy=cl((y-753)*.009)*.4+1
 let ht=Math.max(0,1-Math.abs((d-14)/135))
 let fl=cl((ht+sm*.74+jet*.35+turb*.69-.55)*1.62)*ht
 if(d>0 &&d<218){
 let rise=Math.floor((39+67*cl(.52+sm+turb))*begin)
 let y2=Math.min(h-1,y+rise),x2=Math.max(0,Math.min(w-1,Math.floor(x+22*turb+sm*21)))
 let dd=field[y2*w+x2]-r
 let tip=cl((18-dd)/68)*cl((212-d)/160)*cl(.86+jet*1.55+sm+.45*turb)
 fl=Math.max(fl,tip*.81)
 }
 let crack=cl(1-Math.abs(d)/(3+3*q)),rim=cl(1-Math.abs(d)/17)
 let heat=begin*end*lit*(fl+.74*crack+.41*rim+.27*Math.exp(-Math.abs(d)*.026)*(.93+q*.58))
 let halo=begin*end*cl(1-Math.abs(d)/214)**3
 let op=cl(heat*1.55)
 R=R*(1-op*.63)+heat*439+halo*54
 G=G*(1-op*.9)+Math.min(294,heat**1.39*206)+halo*12
 B=B*(1-op*.93)+Math.min(216,heat*heat*76)
 a[off]=R;a[off+1]=G;a[off+2]=B
 }
 g.putImageData(im,0,0)
 g.save()
 g.globalCompositeOperation='lighter'
 for(let [x,y,at,v,u,rad,l] of ash){
 let z=t-at;if(z<0||z>l||z>1)continue
 let xx=x+u*z+Math.sin(z*6+x)*z*26,yy=y-v*z+66*z*z
 g.globalAlpha=cl(1-z/l)*end;g.lineWidth=rad;g.strokeStyle='#ff8b2f';g.beginPath();g.moveTo(xx,yy);g.lineTo(xx+u*.012,yy-v*.016);g.stroke()
 if(rad>1.35){g.fillStyle='#fffba8';g.fillRect(xx,yy,1.5,1.5)}
 }
 g.restore()
}
;(async()=>{
 let source=fs.readFileSync('work/direct.js','utf8').split('function curtain(')[0]+'return doc} return theatre'
 new Function(source)()(cv,{},createCanvas)(4)
 let doc=g.getImageData(0,0,w,h).data
 g.drawImage(await loadImage('work/img/laugh2.jpg'),0,0,w,h)
 let pic=g.getImageData(0,0,w,h).data,im=g.getImageData(0,0,w,h)
 const ff=spawn('ffmpeg','-y -v error -f rawvideo -pix_fmt rgba -s 1600x900 -r 30 -i pipe:0 -c:v libx264 -threads 6 -crf 15 -preset veryfast -pix_fmt yuv420p -movflags faststart work/fire.mp4'.split(' '),{stdio:['pipe','inherit','inherit']})
 for(let i=0;i<fps*len;i++){
 flame(i/fps,doc,pic,im)
 if(!ff.stdin.write(Buffer.from(cv.data())))await once(ff.stdin,'drain')
 }
 ff.stdin.end();console.log('fire',await once(ff,'exit'))
})()
