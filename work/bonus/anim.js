/* Отдел находок. Stage coordinates and local phase time (seconds).
   All motion is analytical: drawing a time twice produces the same frame. */
window.LostEffects = (() => {
  'use strict'
  const W = 1600, H = 900, { PI, sin, cos, abs, exp, hypot, pow } = Math, TAU = 2 * PI
  const sat = v => v < 0 ? 0 : v > 1 ? 1 : v
  const smooth = (a, b, v) => { const k = sat((v - a) / (b - a)); return k * k * (3 - 2 * k) }
  const sq = x => x * x
  const loop = (x, n) => x - n * Math.floor(x / n)
  let seed = 34831
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const dots = Array.from({length: 158}, () => Array.from({length: 8}, rand))
  const gold = ['#80501b', '#e2af5a', '#fff6cb', '#b47a2c', '#ffe696', '#956027']
  const gleam = ['#ffdb8800', '#ffd66a38', '#fff4bcba', '#ffdb8242', '#ffcb6900']
  let surface, g, sprites, dirty = false
  function gradient(gr, shades) {
    for (let i = 0; i < shades.length; i++) gr.addColorStop(i / (shades.length - 1), shades[i])
    return gr
  }
  const line = (x, y, X, Y, c) => gradient(g.createLinearGradient(x, y, X, Y), c)
  const radial = (x, y, r, c) => gradient(g.createRadialGradient(x, y, 0, x, y, r), c)
  function paint(fill, edge, width = 1) {
    if (fill) { g.fillStyle = fill; g.fill() }
    if (edge) { g.lineWidth = width; g.strokeStyle = edge; g.stroke() }
  }
  function disk(x, y, r, fill, edge, width = 1, a = 0, b = TAU) {
    g.beginPath(); g.arc(x, y, r, a, b); paint(fill, edge, width)
  }
  function rect(x, y, w, h, color) { g.fillStyle = color; g.fillRect(x, y, w, h) }
  function sprite(w, h, make) {
    const save = g, tile = (surface.ownerDocument || document).createElement('canvas')
    tile.width = w; tile.height = h
    g = tile.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round'
    make(w, h)
    g = save
    return tile
  }
  function image(tex, x, y, w, h, alpha = 1) {
    if (alpha < .004 || w <= 0 || h <= 0) return
    const prev = g.globalAlpha
    g.globalAlpha = prev * sat(alpha)
    g.drawImage(tex, x - w * .5, y - h * .5, w, h)
    g.globalAlpha = prev
  }
  function light(rgb) {
    return sprite(126, 126, () => {
      const glow = g.createRadialGradient(63,63,0,63,63,63)
      for (const [at, a] of [[0,1],[.045,.94],[.13,.62],[.3,.235],[.57,.054],[.88,.006],[1,0]])
        glow.addColorStop(at, 'rgba(' + rgb + ',' + a + ')')
      rect(0,0,126,126,glow)
    })
  }
  function glint(x, y, r, power, turn = 0) {
    if (power < .018 || r < .4) return
    g.save(); g.translate(x, y); g.rotate(turn); g.globalAlpha *= sat(power)
    if (sprites.glint && r <= 36) {
      image(sprites.glint,0,0,r*5,r*4)
      g.restore(); return
    }
    image(sprites.honey, 0, 0, r * 3.8, r * 3.8, .78)
    image(sprites.pearl, 0, 0, r * 5, r * .12)
    image(sprites.pearl, 0, 0, r * .13, r * 2.8)
    image(sprites.cross, 0, 0, r * 1.73, r * 1.73)
    g.restore()
  }
  function gem() {
    g.translate(48,48)
    const tones = ['#ffec9a','#fff9d2','#d39a3b','#ffe69b','#b87624','#ffcf64','#fef9c6','#eaac4d','#ffcf71','#fffdee']
    for (let i = 0; i < 10; i++) {
      const a = i * PI/5, b = a + PI/5, r = i % 2 ? 21 : 46, s = 67 - r
      g.beginPath(); g.moveTo(0,0); g.lineTo(r*sin(a),-r*cos(a)); g.lineTo(s*sin(b),-s*cos(b)); g.closePath()
      paint(tones[i], tones[i], .88)
    }
    disk(0,0,13,radial(0,0,13,['#fffde1','#ffffdc00']))
  }
  function bulb() {
    g.translate(28,41)
    g.beginPath(); g.moveTo(-7,-18); g.bezierCurveTo(-8,-10,-14,-7,-14,3)
    g.bezierCurveTo(-14,22,14,22,14,3); g.bezierCurveTo(14,-7,8,-10,7,-18); g.closePath()
    paint(radial(-4,2,20,['#fffef1','#fff4bd','#ffb63c','#c36d13']), '#ffe7aa', 1.4)
    rect(-8,-24,16,9,line(-8,0,8,0,gold))
    for (const y of [-22,-19,-16]) rect(-9,y,18,1.1,'#583819')
    g.beginPath(); g.moveTo(-3,-14); g.lineTo(-5,4); g.lineTo(0,0); g.lineTo(5,4); g.lineTo(3,-14)
    paint(null, '#fffff1', 1.7)
    disk(-6,2,5,null,'#ffffffd3',1.9,2.6,4.2)
  }

  // Eight little successive exposures of a shooting star over winter pines.
  // The sheet is 96 x 512 pixels. The perforations are actual window cutouts.
  function exposures() {
    for (let f = 0; f < 8; f++) {
      g.save(); g.translate(0,64*f)
      g.beginPath(); g.rect(0,0,96,64); g.clip()
      rect(0,0,96,64,line(0,0,0,64,['#031916','#124843','#bb9451','#10302b']))
      for (let k = 0; k < 28; k++) {
        const r = dots[k]
        disk(r[0]*96,r[1]*39,r[2]*.78+.3,'#faeab3')
      }
      const x = 6+f*12, y = 23-11*sin(f*.36)
      g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x-18,y-3+f*1.1,x-34,y+15)
      paint(null, line(x-35,0,x,0,['#fbc55900','#ffdd81']), 1.8)
      disk(x,y,11,radial(x,y,11,['#ffffd5','#ffda8748','#ffdd7800']))
      disk(x,y,1.7,'#fffde0')
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(0,68)
        for (let k = 0; k <= 24; k++)
          g.lineTo(4*k,38+8*i+4*sin(.46*k+.77*i+f*.032)+4*sin(k*.85+i*1.6))
        g.lineTo(96,68); g.closePath()
        paint(['#20524a','#0e322a','#051d19'][i], '#efd29378', 1.2)
      }
      for (let i = 0; i < 12; i++) {
        const m = dots[i+47], px = m[4]*96-f*.62, h = 9+25*m[3]
        for (let j = 0; j < 3; j++) {
          const a = (j*.19+.69)*h, d = (j+3)*h*.041
          g.beginPath(); g.moveTo(px,58-h+j*.18*h)
          g.lineTo(px-d,58-h+a); g.lineTo(px+d,58-h+a)
          paint('#021411')
        }
      }
      g.restore()
    }
  }
  function prepare() {
    sprites = {
      honey: light('255,159,40'), pearl: light('255,248,199'), jade: light('74,216,174'),
      cross: sprite(80,80,() => {
        g.translate(40,40); g.beginPath(); g.moveTo(0,-39)
        g.quadraticCurveTo(2,-2,39,0); g.quadraticCurveTo(2,2,0,39)
        g.quadraticCurveTo(-2,2,-39,0); g.quadraticCurveTo(-2,-2,0,-39)
        g.closePath(); paint('#ffffed')
      }),
      mote: sprite(64,64,() => disk(32,32,31,radial(32,32,31,['#ffecc178','#ffca633b','#ffcd6951','#ffda88aa','#ffb74c00']))),
      star: sprite(96,96,gem), lamp: sprite(56,64,bulb), frames: sprite(96,512,exposures)
    }
    sprites.glint = sprite(160,128,() => glint(80,64,32,1))
  }

  // A point on each edge is projected separately. Rotate a width vector
  // around the 3D tangent so the stock can turn edge-on without stretching.
  const rows = 225, pitch = 5
  function mesh() {
    return Array.from({length: rows}, () => ({x:0,y:0,z:0,u:0,v:0,lit:0}))
  }
  const film = mesh(), silk = mesh(), wire = mesh()
  function wind(mesh, kind, t, offset, side, finale) {
    const f = 1440, radius = (side ? [42, 8, 2.8] : [32, 6.2, 2.25])[kind], lift = exp(-t*2.8)
    const beat = .48*t + side*.92 + finale*1.55
    const omega = [.0104,.0104,.0132][kind], multiplier = [1,1.18,.92][kind]
    const phi = beat + [0,2.61,3.72][kind] + .23 * lift
    const reach = (side ? 53 : 34)*multiplier, base = (side ? 78 : 29) - lift*24
    for (let i = 0; i < rows; i++) {
      const s = i*pitch - 100 + offset, a = s*omega+phi, b = s*.017-.29*t+side*.66+kind
      const ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), ecc = (s-450)/450
      const off = side ? sat((285-s)/325) : 0
      const x = base+reach*sa+7*sb+(side ? -220*off*off : 16*ecc**8)
      const z = 31*ca + 5*cb
      const vx = reach*omega*ca+.119*cb+(side ? 440*off/325 : 128*ecc**7/450)
      const vz = -31*omega*sa-.085*sb
      const h = hypot(1,vx), l = hypot(h,vz)
      const angle = s*(.011+kind*.0025) + .39*sin(b) + .54*t + .72*side + kind*2.1 + finale
      const c = cos(angle)*radius/h, d = sin(angle)*radius/(l*h)
      const dx = c-vz*vx*d, dy = -vx*c-vz*d, dz = h*h*d
      const L = f/(f+z-dz), R = f/(f+z+dz)
      const ax = 800+(x-dx-800)*L, ay = 450+(s-dy-450)*L
      const bx = 800+(x+dx-800)*R, by = 450+(s+dy-450)*R
      const m = mesh[i]
      m.x = (ax+bx)*.5; m.y = (ay+by)*.5; m.z = z
      m.u = (bx-ax)*.5; m.v = (by-ay)*.5
      m.lit = .5+.5*cos(2.8*angle+.7*sa-1.74*beat)
    }
  }
  function trace(m, w, lineTo = true) {
    const x = m.x+w*m.u, y = m.y+w*m.v
    if (lineTo) g.lineTo(x,y)
    else g.moveTo(x,y)
  }
  function band(m, a, b, w) {
    g.beginPath()
    trace(m[a], -w, false)
    for (let i=a+1; i<=b; i++) trace(m[i], -w)
    for (let i=b; i>=a; i--) trace(m[i], w)
    g.closePath()
  }
  function hole(a, m, b, side) {
    // Short chamfers on each corner of the sprocket hole.
    const x=m.x, y=m.y, u=m.u*side, v=m.v*side
    const dx=(b.x-a.x+(b.u-a.u)*side*.83)*.266
    const dy=(b.y-a.y+(b.v-a.v)*side*.83)*.266
    g.moveTo(x+.76*u-.69*dx,y+.76*v-.69*dy)
    g.lineTo(x+.79*u-dx,y+.79*v-dy)
    g.lineTo(x+.88*u-dx,y+.88*v-dy)
    g.lineTo(x+.91*u-.69*dx,y+.91*v-.69*dy)
    g.lineTo(x+.91*u+.69*dx,y+.91*v+.69*dy)
    g.lineTo(x+.88*u+dx,y+.88*v+dy)
    g.lineTo(x+.79*u+dx,y+.79*v+dy)
    g.lineTo(x+.76*u+.69*dx,y+.76*v+.69*dy)
    g.closePath()
  }
  const foilColor = ['#674013','#b27b32','#ffd983','#cd9139','#f0c176','#fff4bb','#a66c29']
  function spool(frameNo, t) {
    for (let j = 0; j + 8 < rows; j += 8) {
      const p = film[j], q = film[j+8], m = film[j+4], {x,y,u,v,lit} = m
      if (y < -80 || y > H+80) continue
      const dx = q.x-p.x, dy = q.y-p.y, proj = abs(u*dy-v*dx)/hypot(dx,dy)
      const shine = line(x-u,y-v,x+u+.01,y+v,foilColor)
      band(film, j, j+8, 1)
      for (let h = j+1; h<=j+7; h+=2) {
        hole(film[h-1],film[h],film[h+1],-1)
        hole(film[h-1],film[h],film[h+1],1)
      }
      g.fillStyle=shine; g.fill('evenodd')
      g.fillStyle='rgba(20,15,6,' + (.07+.53*(1-lit)) + ')'; g.fill('evenodd')
      if (proj < 1.1) continue
      band(film,j,j+8,.68)
      paint('#031713','#ab874e',.9)
      g.save(); g.clip()
      if (proj > 4) {
        g.save(); g.transform(u*.018,v*.018,dx*.016,dy*.016,x,y)
        g.globalAlpha *= (.64 + .28*lit) * smooth(4,19,proj)
        g.drawImage(sprites.frames,0,64*loop(j/8-frameNo,8),96,64,-48,-32,96,64)
        g.restore()
      }
      const gloss = pow(lit,5)
      g.globalAlpha *= .15+.43*gloss
      rect(x-110,y-100,220,200,line(x-u,y-v,x+u,y+v,gleam))
      g.restore()
      g.beginPath(); trace(p,-.702,false); trace(p,.702)
      paint(null,'#251c10',3.75); paint(null,'#d9a552',.87)
    }
    for (const edge of [-1,1]) {
      g.beginPath()
      for (let j=0;j<rows;j++) trace(film[j],edge,j>0)
      paint(null, '#59381e',2.25); paint(null, '#ffdb8c',1.06)
    }
    // Slide the catchlights continuously, independent of the perforation pitch.
    const period = TAU/.021
    let j=0
    for (let y=loop(-t*1.18/.021,period); y<H; y+=period) {
      while (j+2<rows && film[j+1].y<y) j++
      const a=film[j],b=film[j+1],k=sat((y-a.y)/(b.y-a.y))
      const x=a.x+k*(b.x-a.x), u=a.u+k*(b.u-a.u), v=a.v+k*(b.v-a.v)
      const alpha = smooth(4,24,abs(u))*smooth(0,28,y)*smooth(H,H-28,y)
      glint(x+u, y+v, 10+13*a.lit, .62*alpha)
    }
  }
  function satin(mesh, front, fine) {
    const shade = g.createLinearGradient(0,-123,0,1028)
    for (let i=0;i<rows;i+=3) {
      const m=mesh[i], l=m.lit
      const k=.17+.39*l+.44*l**5, s=front ? k : k*.84
      shade.addColorStop(sat((m.y+123)/1151), 'rgb('+Math.round(76+245*s)+','+
        Math.round(37+219*s)+','+Math.round(6+186*s*s)+')')
    }
    let a=0
    while (a<rows-1) {
      const near=mesh[a].z < 0
      let b=a+1
      while (b<rows-1 && (mesh[b].z < 0)===near) b++
      if (front === near) {
        band(mesh,a,b,1); paint(shade,'#ffe69394',fine ? .65 : 1)
        g.beginPath()
        for (let j=a;j<=b;j++) trace(mesh[j], .62, j>a)
        paint(null,'#fff2ad8f',fine ? .62 : 1.1)
        if (!fine) {
          g.beginPath()
          for (let j=a;j<=b;j++) trace(mesh[j],-.82,j>a)
          paint(null,'#4f2b0e9a',1.1)
        }
      }
      a=b
    }
  }

  function corner(t, side, finale) {
    const travel = (side ? -1 : 1) * ((finale ? 63 : 41)*t + 84*(1-exp(-t*1.73)))
    wind(film,0,t,loop(travel,pitch*8),side,finale)
    wind(silk,1,t,0,side,finale)
    wind(wire,2,t,0,side,finale)
    g.save()
    if (side) { g.translate(747,955); g.rotate(-PI/2) }
    g.globalAlpha *= (side ? .88 : .83) + .11*finale
    satin(silk,false,false); satin(wire,false,true)
    spool(Math.floor(travel/(pitch*8)), t)
    satin(silk,true,false); satin(wire,true,true)
    g.restore()
  }
  // Loose cables with a little independent pendulum motion at each socket.
  function festoon(x, y, w, rise, dip, bulbs, t, end) {
    const sway = 4*sin(.81*t+x)-11*exp(-1.6*t)*cos(t*4.3)
    const depth = dip + sway
    g.beginPath(); g.moveTo(x,y)
    g.quadraticCurveTo(x+w*.5, y+rise*.5+depth*2,x+w,y+rise)
    paint(null,'#19150ef5',3.2); paint(null,line(x,0,x+w,0,['#7b5829','#826234','#483925','#936133']),1.3)
    for (let i=0; i<bulbs; i++) {
      const k = dots[i+bulbs], u = (i+.34)/bulbs
      const px=x+w*u, py=y+rise*u+4*depth*u*(1-u)
      const s=.47+.17*k[0], hot=pow(.5+.5*cos(1.58*t-1.1*i+x),4), a=.61+hot*.35
      const wind=.115*sin(t*1.6+k[3]*2+i*.41)+sway*.011
      g.save(); g.translate(px,py); g.rotate(wind)
      const dy=(33+12*k[1])*s
      rect(-.9,0,1.8,dy-18*s,'#96805a')
      image(sprites.honey,0,dy,174*s,174*s,a)
      image(sprites.lamp,0,dy-8*s,56*s,64*s,.96)
      image(sprites.pearl,0,dy,48*s,48*s,.79)
      glint(0,dy,10+8*hot,hot*(.48+end*.36),-wind)
      g.restore()
    }
  }
  function dust(t, end) {
    const count=end ? 142 : 100
    for (let i=0; i<count; i++) {
      const [u,v,a,b,c,d,e] = dots[i]
      const twinkle=pow(.5+.5*cos(u*62+t*(.93+1.31*d)),3)
      let x, y
      if (i%3===0) {
        x = i%2 ? 1542+56*sin(t*.32+u*29) : 43+47*sin(t*.44+u*17)
        y = loop(v*1040-(a*57+12)*t,1040)-70
      } else {
        x = loop(1680*u+(6+17*a)*t,1680)-40
        y = i%3===1 ? 860+36*sin(v*TAU+t*.63) : 46+41*sin(v*TAU+t*.31)
      }
      const r = 1.6+4.2*c*c, light = (.12+.76*twinkle)*(.3+.7*e)
      if (i%6===0) {
        image(sprites.mote,x,y,13+27*c,13+27*c,.18+.3*twinkle)
        image(sprites.honey,x,y,89,89,.1+.22*twinkle)
      } else {
        image(b>.14 ? sprites.pearl : sprites.jade, x,y,r*4,r*4,light)
        if (i%5===0) glint(x,y,5+11*b,twinkle*.82,t*.41+u)
      }
    }
  }
  function frame(t, finale) {
    for (const x of [32,1568]) {
      image(sprites.honey,x,858,494,264,.25+.06*cos(t*.86))
      image(sprites.honey,x,36,314,194,.23)
    }
    festoon(-44,-38,437,23,68,7,t,finale)
    festoon(393,-15,483,-58,65,8,t+.4,finale)
    corner(t,0,finale); corner(t,1,finale)
    dust(t,finale)
    const settle = exp(-2*t)
    glint(82+1350*(1-settle),868+19*sin(4*t),45,.83*settle)
    if (finale) for (let j=0; j<18; j++) {
      const [u,v,a,b,c] = dots[j+93], x=loop(1640*u+64*t,1640)-20
      const y=856+27*sin(TAU*v+t*1.3), r=7+22*a
      g.save(); g.translate(x,y); g.rotate(b*4+t*(1+c))
      image(sprites.star,0,0,r,r,.38+.4*sq(sin(t+v*TAU)))
      g.restore()
    }
    // Exclude the title, controls and the detective's face without putting
    // a full-viewport antialias mask on each individual film frame and bulb.
    g.clearRect(111,105,1214,641)
    g.clearRect(111,746,639,66)
  }

  // Closing iris of a brass camera. Every blade shares its two radial edges
  // with the neighbouring blades. It closes fully when the photo is changed.
  function aperture(n) {
    const k=abs(n), delta=TAU/11, R=225, r=R*.88*(1-exp(-sq(n/.355)))
    const b=Math.acos(r/R)*.92
    const metal=line(-201,-165,206,190,gold)
    g.save(); g.rotate(n*1.03-.46)
    disk(0,0,282,'#101510',metal,4)
    disk(0,0,272,'#22231a','#674e26',2)
    disk(0,0,260,'#0a1411',metal,2)
    for (let j=0; j<96; j++) {
      const major = j%8===0
      rect(major ? -2 : -.8,major ? 245 : 250,major ? 4 : 1.6,major ? 10 : 5, major ? '#fff0b6' : '#bb975b')
      g.rotate(TAU/96)
    }
    disk(0,0,R+7,'#050f0d',metal,5)
    disk(0,0,R,radial(32,-28,R,['#154f45','#0a231e','#020907']))
    disk(0,0,101,null,'#87c6934d',3)
    for (let i=0; i<11; i++) {
      const grad = line(r,0,R*cos(b),R*sin(b),['#031411','#0e3129','#315045','#0e221e'])
      g.beginPath(); g.moveTo(r,0)
      g.arc(0,0,R,b,b+delta)
      g.lineTo(r*cos(delta),r*sin(delta)); g.closePath()
      paint(grad,'#09100f',2.2)
      g.beginPath(); g.moveTo(r*cos(delta),r*sin(delta)); g.lineTo(r,0); g.lineTo(R*cos(b),R*sin(b))
      paint(null,line(r,0,R*cos(b),R*sin(b),['#fff4c9','#c59c56','#676441']),1.4)
      g.rotate(delta)
    }
    g.restore()
    const alpha=.36+(.64*(1-k))
    glint(224*cos(n*1.81-1),224*sin(n*1.81-1),27,alpha)
    image(sprites.jade,102,-87,443,295,.24)
  }
  function gate(edge, y, shift) {
    rect(-982,y-36,1964,72, line(0,y-36,0,y+36,['#090e0b','#382d1e','#2d2416','#100f0b']))
    for (const offset of [-36,36]) {
      rect(-982,y+offset,1964,2,line(-982,0,982,0,gold))
    }
    for (let i=-14; i<=14; i++) {
      const x = i*76+shift-21
      if (abs(x)>949) continue
      g.beginPath(); g.roundRect(x,y-15,41,30,6)
      paint('#040a08', '#c69d5c', 1.4)
      rect(x+6,y-14*edge,29,1,'#ffeaab8f')
    }
  }
  function cut(t) {
    if (t<=0 || t>=.88) return
    const n=(t-.42)/(t<.42 ? .42 : .46), k=abs(n)
    const cx=800+n*(2130*k+152)
    g.translate(cx,450); g.rotate(-.063+.063*n)
    // A single travelling film gate instead of a sequence of white flashes.
    rect(-984,-583,1968,1166,line(-984,0,984,0,['#834e1b','#1e2118','#091613','#18221a','#b3732e']))
    rect(-956,-565,1912,1130,radial(0,0,969,['#195745','#0a2f28','#051915','#070d0a']))
    g.beginPath(); g.roundRect(-873,-334,1746,668,29)
    paint(null,'#e8c4869d',1.8)
    g.beginPath(); g.roundRect(-882,-343,1764,686,36)
    paint(null,'#edcf843d',1)
    const slide = loop(n*272,76)
    for (const sign of [-1,1]) {
      gate(sign,sign*405,slide)
      for (const dir of [-1,1]) {
        g.beginPath(); g.moveTo(dir*632,sign*246); g.lineTo(dir*740,sign*246); g.lineTo(dir*740,sign*149)
        paint(null,'#dbb974',4)
        disk(dir*850,sign*311,5,'#daac62','#734822',2)
      }
      rect(sign>0 ? 302 : -849,-.7,547,1.4,'#ffc36d69')
      for (let j=0; j<12; j++)
        rect(sign*(336+j*38),j%3 ? -4 : -10,1.6,j%3 ? 8 : 20,'#eac18180')
    }
    for (const [u,v,a,b,c] of dots)
      disk(-891+1782*u,-317+634*v,.5+1.6*a,null,b>.61 ? '#f5c47853' : '#00000080',.7+c)
    g.save(); g.scale(1+.12*(1-k),1+.12*(1-k))
    aperture(n); g.restore()
    for (const side of [-1,1]) {
      const x=side*982
      rect(x-3,-583,6,1166,'#ffe191')
      image(sprites.honey,x,0,258,2300,.87)
      image(sprites.pearl,x,0,33,1700,.66)
    }
    const flare=exp(-sq(n/.204)), fx=n*1380
    g.save(); g.translate(fx,fx*-.1); g.rotate(.21)
    rect(-242,-800,484,1600,line(-242,0,242,0,['#ffe3a200','#f89c4620','#ffda944f','#ffdc7e10','#ffe39b00']))
    g.restore()
    image(sprites.honey,fx,0,1364,815,flare*.93)
    image(sprites.pearl,fx,0,2660,34,flare)
    image(sprites.pearl,fx,0,600,177,flare*.93)
    glint(fx,0,21+42*flare,.97*flare,.005)
  }

  // The centre is hollow, so the host's magnifier and the actual object are
  // still readable. Analytic drag and gravity keep the flight seekable.
  function found(t,x,y) {
    if (t<=0 || t>=2) return
    g.translate(x,y)
    const strike=smooth(0,.056,t)*(1-smooth(.12,.66,t)), release=1-exp(-6*t)
    const ring=39+105*release
    if (strike>.002) {
      g.save(); g.globalAlpha *= strike
      disk(0,0,ring+23,radial(0,0,ring+23,['#ffe28800','#ffcf5f00','#ffdc6e00','#f9aa4436','#ffd98100']))
      disk(0,0,ring,null,'#ffe8acbd',1.7)
      for (let i=0; i<4; i++) {
        const start=i*PI/2+.79*release-.44
        disk(0,0,ring*.82,null,'#ffedb3',3.3,start,start+.86)
        glint(ring*.82*cos(start+.86),ring*.82*sin(start+.86),23,1)
      }
      g.restore()
    }
    for (let j=0; j<111; j++) {
      const [u,v,a,b,c,d,e,h] = dots[j]
      const age=t-.157*u*u, star=j<17, spark=j<63
      if (age<=0) continue
      const life=star ? 1.08+.75*h : spark ? .57+.84*h : .33+.54*h
      if (age>=life) continue
      const q=age/life, power=smooth(0,.055,age)*(1-smooth(.43,1,q))
      const angle=2.39996323*j+.52*(c-.5), co=cos(angle), si=sin(angle)
      const drag=star ? 2.83 : 3.8
      const flight=1-exp(-age*drag)
      const range=(star ? 188 : 127)+198*v
      const distance=40+flight*range
      const px=co*distance, py=si*distance*.82-88*flight+age*age*(56+83*d)
      if (star) {
        const r=(20+24*b)*power**.42, roll=.36+.64*abs(cos(6*age+d*TAU))
        image(sprites.honey,px,py,r*3,r*3,power*.6)
        g.save(); g.translate(px,py); g.rotate(4.8*age*(e-.44)+a*TAU)
        image(sprites.star,0,0,r*roll,r,power)
        g.restore()
        glint(px-r*.22,py-r*.3,r*.53,power*pow(.5+.5*cos(12*age+TAU*h),5))
      } else {
        const r=(1.6+3.11*a)*power
        const tail=range*(1-flight)*(.085+.15*b)
        g.save(); g.globalAlpha *= power
        if (tail>1) {
          const tx=px-tail*co, ty=py-tail*(si*.82-88/range)
          g.beginPath();g.moveTo(tx,ty);g.lineTo(px,py)
          paint(null,line(tx,ty,px,py,['#ffb84700',e>.19 ? '#ffe594' : '#baffd7']),r*.63)
        }
        image(e>.19 ? sprites.honey : sprites.jade,px,py,9*r,9*r,.97)
        disk(px,py,.65*r,'#fffde0')
        if (spark && j%3===0) glint(px,py,r*3.6,.73,.63*t)
        g.restore()
      }
    }
  }

  function stop() {
    if (g) { g.save(); g.resetTransform(); g.clearRect(0,0,W,H); g.restore() }
    surface=null; g=null; sprites=null; dirty=false
  }
  function mount(canvas) {
    if (canvas===surface && g) return
    stop()
    if (!canvas) return
    surface=canvas
    if (canvas.width!==W) canvas.width=W
    if (canvas.height!==H) canvas.height=H
    g=canvas.getContext('2d',{alpha:true})
    if (g) { prepare(); dirty=true }
  }
  function draw(t,mode,x=800,y=450) {
    if (!g) return
    // The host calls draw throughout the search. Once transparent, leave the
    // canvas untouched until the next cue, so the compositor can reuse it.
    const show = Number.isFinite(t) && t>=0 && (mode==='open' || mode==='end' ||
      (mode==='cut' && t>0 && t<.88) ||
      (mode==='found' && t>0 && t<2 && Number.isFinite(x) && Number.isFinite(y)))
    if (!show && !dirty) return
    g.save()
    try {
      g.resetTransform()
      if (dirty) g.clearRect(0,0,W,H)
      dirty=show
      if (!show) return
      g.globalCompositeOperation='source-over'; g.globalAlpha=1
      g.lineJoin='round'; g.lineCap='round'
      if (mode==='open' || mode==='end') frame(t,Number(mode==='end'))
      else if (mode==='cut') cut(t)
      else found(t,x,y)
    } finally { g.restore() }
  }
  return { mount, draw, stop }
})()
