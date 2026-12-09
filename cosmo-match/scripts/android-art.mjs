import { createCanvas, loadImage } from '@napi-rs/canvas'
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../android/app/src/main/res/',import.meta.url)
const mark = await loadImage(fileURLToPath(new URL('../public/art/icon-512.png',import.meta.url)))
const densities = {mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192}
for(const [density,size] of Object.entries(densities)){
  for(const name of ['ic_launcher','ic_launcher_round','ic_launcher_foreground']){
    const target=new URL('mipmap-'+density+'/'+name+'.png',root)
    if(!existsSync(target))continue
    const canvas=createCanvas(name.endsWith('foreground')?size*2:size,name.endsWith('foreground')?size*2:size)
    const ctx=canvas.getContext('2d')
    if(name.endsWith('round')){ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.clip()}
    if(name.endsWith('foreground'))ctx.drawImage(mark,size*.26,size*.26,size*1.48,size*1.48)
    else ctx.drawImage(mark,0,0,size,size)
    writeFileSync(target,canvas.toBuffer('image/png'))
  }
}
for(const folder of readdirSync(root).filter(name=>name.startsWith('drawable'))){
  const file=new URL(folder+'/splash.png',root)
  if(!existsSync(file))continue
  const template=await loadImage(fileURLToPath(file))
  const canvas=createCanvas(template.width,template.height),ctx=canvas.getContext('2d')
  const size=Math.round(Math.min(template.width,template.height)*.34)
  ctx.fillStyle='#080d20';ctx.fillRect(0,0,template.width,template.height)
  ctx.drawImage(mark,(template.width-size)/2,(template.height-size)/2,size,size)
  writeFileSync(file,canvas.toBuffer('image/png'))
}
