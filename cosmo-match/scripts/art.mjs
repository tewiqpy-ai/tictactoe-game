import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { random } from '../src/engine/random.ts'

const dir = new URL('../public/art/',import.meta.url)
mkdirSync(dir,{recursive:true})
const save = (name,canvas,format='webp') => writeFileSync(new URL(name+'.'+format,dir),canvas.toBuffer('image/'+format))
const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x))
const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t)
const blend = (v,amount) => v.map(x=>Math.round(clamp(x*amount,0,255)))
const rgb = (v) => 'rgb('+v.join(',')+')'
const tau = Math.PI*2
const palette = [
  [[30,48,93],[170,224,255],[249,217,178]], [[12,26,118],[88,171,254],[114,193,245]],
  [[10,73,93],[151,241,222],[213,249,230]], [[83,45,46],[236,180,112],[247,221,157]],
  [[81,41,38],[252,181,125],[220,130,94]], [[89,23,26],[233,126,69],[251,193,121]],
  [[8,38,95],[70,151,226],[83,160,119]], [[96,41,24],[255,181,90],[249,225,171]],
  [[40,39,58],[184,171,165],[227,205,185]], [[211,46,5],[255,193,64],[255,250,184]],
]
function field(x,y,z,seed) {
  let out=0,weight=.53,freq=3.2
  for(let i=0;i<5;i++){
    const wave=Math.sin((x*1.41+y*.67+z*.91)*freq+seed+i*3)
      *Math.cos((x*.21-y*1.36+z*1.12)*freq+seed*3+i)
      *Math.sin((x*.77+y*1.15-z*.64)*freq-seed+i*2)
    out+=wave*weight
    weight*=.53;freq*=2.16
  }
  return out
}
function planet(type,size,options={}) {
  const c=createCanvas(size,size), ctx=c.getContext('2d'), data=ctx.createImageData(size,size)
  const [shadow,bright,extra]=palette[type], r=size*.36, center=size/2
  for(let py=0;py<size;py++) for(let px=0;px<size;px++){
    const x=(px-center)/r,y=(py-center)/r,d=x*x+y*y, i=(py*size+px)*4
    if(d>1.015) continue
    const z=Math.sqrt(Math.max(0,1-d)), phase=field(x,y,z,type+3)
    const lat=y*.91+x*.34
    const gas=[1,2,3,4,7,9].includes(type)
    const bands=gas ? .27*Math.sin(lat*(type===4 ? 25 : 31)+phase*4)+.1*Math.sin(lat*72+phase*18) : 0
    const grit=field(x*5,y*5,z*5,type+8)*.21
    let ratio=clamp(.53+phase*.94+bands+grit), col=mix(shadow,bright,ratio)
    if(type===6) {
      if(phase>.055) col=mix(extra,[31,99,66],clamp(phase*3))
      const clouds=field(x*1.1-.13,y*1.16+.1,z*1.16,type+22)
      if(clouds>.14) col=mix(col,[229,243,250],clamp((clouds-.14)*4))
    } else col=mix(col,extra,clamp((phase+bands-.13)*1.7))
    const light=clamp(-x*.49-y*.58+z*.65), rim=Math.pow(1-z,3)*Math.max(0,.39-y*.19-x*.12)
    const ambient=options.darkSide ?? .23
    col=mix(blend(col,type===9 ? .75+light*.64 : ambient+.97*Math.pow(light,.78)),bright,rim)
    data.data.set([...col.map(v=>Math.round(clamp(v,0,255))),Math.round(clamp((1.015-d)*125)*255)],i)
  }
  ctx.putImageData(data,0,0)
  if(type===3){
    ctx.save();ctx.translate(center,center);ctx.rotate(-.27)
    for(let i=0;i<18;i++){
      ctx.strokeStyle=i%4===0 ? '#ab8d62aa' : '#f8d59b83';ctx.lineWidth=size*.003
      ctx.beginPath();ctx.ellipse(0,0,size*(.37+i*.006),size*(.115+i*.0022),0,0,Math.PI);ctx.stroke()
    }
    ctx.restore()
  }
  return c
}

for(let i=0;i<10;i++) save('world-'+i,planet(i,368))

const scene=createCanvas(1600,900), sc=scene.getContext('2d'), rng=random(0xd0a406)
sc.fillStyle='#070d20';sc.fillRect(0,0,1600,900)
for(const [x,y,r,a] of [[1150,480,740,.6],[1080,180,590,.42],[680,680,550,.17],[1410,150,540,.28]]){
  const grad=sc.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,'rgba(49,90,162,'+a+')');grad.addColorStop(1,'rgba(24,18,59,0)')
  sc.fillStyle=grad;sc.fillRect(0,0,1600,900)
}
for(let i=0;i<1700;i++){
  const x=rng.next()*1600,y=rng.next()*900
  const brightness=.08+rng.next()*.62, radius=.18+rng.next()*(i%13===0 ? 1.65 : .7)
  sc.fillStyle='rgba('+ (i%7===0 ? '251,194,163,' : '171,215,255,')+brightness+')'
  sc.beginPath();sc.arc(x,y,radius,0,tau);sc.fill()
}
sc.save();sc.translate(1162,492);sc.rotate(-.32)
for(let i=0;i<3;i++){sc.strokeStyle=['#a5eaff41','#68a5f14d','#5f95d433'][i];sc.lineWidth=1+i*.7;sc.beginPath();sc.ellipse(0,0,420+i*47,124+i*29,0,0,tau);sc.stroke()}
sc.restore()
const glow=sc.createRadialGradient(1130,468,210,1130,468,470)
glow.addColorStop(0,'#83bdff30');glow.addColorStop(.4,'#6497ee25');glow.addColorStop(1,'#3348b100')
sc.fillStyle=glow;sc.fillRect(590,0,1010,900)
sc.drawImage(planet(0,930,{darkSide:.18}),665,20)
for(const [x,y,r] of [[733,215,3],[1420,190,2.4],[1518,644,2.8],[931,751,2.3],[1220,66,2.5]]){
  sc.fillStyle='#e7f7ff';sc.beginPath();sc.arc(x,y,r,0,tau);sc.fill()
  sc.strokeStyle='#bbdaff7d';sc.beginPath();sc.moveTo(x-3*r,y);sc.lineTo(x+3*r,y);sc.moveTo(x,y-3*r);sc.lineTo(x,y+3*r);sc.stroke()
}
save('frontier',scene)

const names=['ruby','ice','emerald','gold','violet','planet','energy']
const gemColors=[[245,53,92],[76,179,255],[41,223,148],[255,204,62],[166,107,255],[255,137,65],[46,226,223]]
function poly(points, top=.7, depth=.60){
  const upper=points.map(([x,y])=>[x*top,y*top,depth])
  const lower=points.map(([x,y])=>[x*.74,y*.74,-depth*.55])
  const middle=points.map(([x,y])=>[x,y,0])
  const faces=[upper]
  for(let i=0;i<points.length;i++){
    const j=(i+1)%points.length
    faces.push([upper[i],middle[i],middle[j],upper[j]],[middle[i],lower[i],lower[j],middle[j]])
  }
  return faces
}
const faceted = [
  [[0,-1],[-.81,-.29],[-.58,.59],[0,1],[.58,.59],[.81,-.29]],
  [[-.47,-.9],[-.89,-.42],[-.78,.44],[-.27,.83],[.34,.9],[.76,.36],[.76,-.57],[.21,-.95]],
  [[-.47,-.79],[-.77,-.49],[-.77,.49],[-.47,.79],[.47,.79],[.77,.49],[.77,-.49],[.47,-.79]],
  Array.from({length:10},(_,i)=>[-Math.sin(i*Math.PI/5)*(i%2?.54:1),-Math.cos(i*Math.PI/5)*(i%2?.54:1)]),
  [],[],[[0,-1],[-.48,-.62],[-.9,.12],[-.56,.71],[.10,.99],[.83,.21],[.54,-.58]],
]
function mesh(ctx,faces,color,size,angleX,angleY,roll=0) {
  const sx=Math.sin(angleX),cx=Math.cos(angleX),sy=Math.sin(angleY),cy=Math.cos(angleY),sr=Math.sin(roll),cr=Math.cos(roll)
  const transform=([x,y,z])=>{
    const ax=x*cr-y*sr, ay=x*sr+y*cr
    const zz=z*cx+ay*sx, yy=ay*cx-z*sx
    return [ax*cy+zz*sy,yy,zz*cy-ax*sy]
  }
  const transformed=faces.map(face=>face.map(transform)).sort((a,b)=>a.reduce((s,p)=>s+p[2],0)/a.length-b.reduce((s,p)=>s+p[2],0)/b.length)
  const light=[-.48,-.63,.65], center=size/2, scale=size*.37
  for(const [index,face] of transformed.entries()){
    const [a,b,c]=face
    const [u,v,w]=b.map((p,i)=>p-a[i]),[x,y,z]=c.map((p,i)=>p-a[i])
    let normal=[v*z-w*y,w*x-u*z,u*y-v*x]
    const len=Math.hypot(...normal)||1
    normal=normal.map(p=>p/len)
    if(normal[2]<0) normal=normal.map(p=>-p)
    const lum=clamp(normal.reduce((s,p,i)=>s+p*light[i],0))
    const projected=face.map(p=>[center+p[0]*scale*(1+p[2]*.16),center+p[1]*scale*(1+p[2]*.16)])
    const grad=ctx.createLinearGradient(center*.31,center*.36,center*1.65,center*1.71)
    grad.addColorStop(0,rgb(mix(blend(color,.34+lum*.83),[255,255,255],.08+lum*.31)))
    grad.addColorStop(.55,rgb(blend(color,.45+lum*.75+(index%3)*.035)))
    grad.addColorStop(1,rgb(blend(color,.19+lum*.5)))
    ctx.fillStyle=grad;ctx.strokeStyle=rgb(mix(blend(color,.47+lum*.82),[242,250,255],lum*.35))
    ctx.lineWidth=size*.012
    ctx.beginPath();projected.forEach(([px,py],i)=>i ? ctx.lineTo(px,py) : ctx.moveTo(px,py));ctx.closePath();ctx.fill();ctx.stroke()
  }
}
const sheet=createCanvas(112*7,112)
for(const [index,name] of names.entries()){
  const s=112,c=createCanvas(s,s),ctx=c.getContext('2d'),color=gemColors[index]
  const drop=ctx.createRadialGradient(56,85,1,56,85,43)
  drop.addColorStop(0,'#050816c4');drop.addColorStop(1,'#05081600')
  ctx.fillStyle=drop;ctx.fillRect(10,65,92,42)
  if(index===4 || index===5){
    if(index===5) {
      ctx.save();ctx.translate(56,56);ctx.rotate(-.4);ctx.strokeStyle='#ffdcafa4';ctx.lineWidth=2
      ctx.beginPath();ctx.ellipse(0,0,49,15,0,0,tau);ctx.stroke();ctx.restore()
    }
    const grad=ctx.createRadialGradient(43,38,1,57,56,44)
    grad.addColorStop(0,rgb(mix(color,[255,255,255],.52)));grad.addColorStop(.42,rgb(color));grad.addColorStop(.92,rgb(blend(color,.35)));grad.addColorStop(1,rgb(blend(color,.6)))
    ctx.fillStyle=grad;ctx.beginPath();ctx.arc(56,55,index===4?36:33,0,tau);ctx.fill()
    ctx.save();ctx.clip();ctx.rotate(-.24)
    for(let j=0;j<7;j++){
      ctx.strokeStyle=j%3===0 ? '#fff6dc72' : '#11072854';ctx.lineWidth=j%3===0?2:4
      ctx.beginPath()
      ctx.moveTo(5,38+j*7);ctx.bezierCurveTo(41,58+j*6,67,31+j*6,113,41+j*5);ctx.stroke()
    }
    ctx.restore()
    if(index===5){
      ctx.save();ctx.translate(56,56);ctx.rotate(-.4);ctx.strokeStyle='#ffdeb8d9';ctx.lineWidth=2
      ctx.beginPath();ctx.ellipse(0,0,49,15,0,0,Math.PI);ctx.stroke();ctx.restore()
    }
  } else mesh(ctx,poly(faceted[index],index===3?.46:.62,index===3?.38:.63),color,s,-.15,-.21,index===6?.15:-.08)
  save('gem-'+name,c)
  sheet.getContext('2d').drawImage(c,index*112,0)
}
save('board-atlas',sheet)

const shipSheet=createCanvas(208*12,208)
const shipFaces=[
  [[0,-1,0],[-.28,.34,.15],[0,.54,.32],[.28,.34,.15]],
  [[0,-1,0],[.28,.34,.15],[.19,.53,-.19],[0,.39,-.27]],
  [[0,-1,0],[0,.39,-.27],[-.19,.53,-.19],[-.28,.34,.15]],
  [[-.15,-.12,.08],[-.93,.55,-.22],[-.55,.47,.03],[-.24,.54,.15]],
  [[.15,-.12,.08],[.93,.55,-.22],[.55,.47,.03],[.24,.54,.15]],
  [[-.27,.36,-.1],[.27,.36,-.1],[.24,.72,.01],[-.24,.72,.01]],
  [[0,-.55,.16],[-.107,.11,.21],[0,.26,.27],[.107,.11,.21]],
]
for(let i=0;i<12;i++){
  const c=createCanvas(208,208)
  mesh(c.getContext('2d'),shipFaces,[128,219,255],208,-.73,i*tau/12,.23)
  shipSheet.getContext('2d').drawImage(c,i*208,0)
  if(i===1) save('ship-hero',c)
}
save('ships',shipSheet)
for(const [part,theme] of palette.entries()){
  const views=createCanvas(208*12,208)
  const width=1.05+part*.055, depth=.08+(part%4)*.06
  const body=shipFaces.map((face,faceIndex)=>face.map(([x,y,z])=>[x*(faceIndex===3||faceIndex===4?width:1),y,z]))
  if(part%2===0) body.push([[-.81,.5,-.05],[-.58,.22,.11],[-.52,.62,depth],[-.65,.72,.06]],
    [[.81,.5,-.05],[.58,.22,.11],[.52,.62,depth],[.65,.72,.06]])
  else body.push([[-.28,.32,.11],[0,.8,.42],[.28,.32,.11]],[[.05,.26,.23],[0,.76,.53],[-.05,.26,.23]])
  for(let i=0;i<12;i++){
    const c=createCanvas(208,208)
    mesh(c.getContext('2d'),body,mix(theme[1],theme[2],.27),208,-.73,i*tau/12,.23)
    views.getContext('2d').drawImage(c,i*208,0)
  }
  save('ships-chapter-'+(part+1),views)
}
for(const size of [192,512]){
  const c=createCanvas(size,size), ctx=c.getContext('2d'),grad=ctx.createLinearGradient(0,0,size,size)
  grad.addColorStop(0,'#152c58');grad.addColorStop(1,'#070d22');ctx.fillStyle=grad;ctx.fillRect(0,0,size,size)
  const faces=poly(faceted[3],.48,.5);mesh(ctx,faces,[117,236,255],size,-.08,-.18,.2)
  save('icon-'+size,c,'png')
}
console.log('Rendered gem atlas, seven gems, ten planets, space background, 12 ship views and PWA icons.')
