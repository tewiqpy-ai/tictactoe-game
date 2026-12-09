import { useEffect, useRef } from 'react'
import { random } from '../engine/random.ts'

export function SpaceField({fps}:{fps:number}) {
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const canvas=ref.current, ctx=canvas?.getContext('2d')
    if(!canvas||!ctx||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const rng=random(0x71be23)
    const stars=Array.from({length:110},()=>({x:(rng.next()-.5)*8,y:(rng.next()-.5)*5,z:.12+rng.next()*2,hue:180+Math.floor(rng.next()*100)}))
    let raf=0,last=0,ox=0,oy=0,px=0,py=0
    const host=canvas.parentElement!
    const resize=()=>{
      const ratio=Math.min(1.5,devicePixelRatio)
      canvas.width=Math.max(1,Math.floor(canvas.clientWidth*ratio))
      canvas.height=Math.max(1,Math.floor(canvas.clientHeight*ratio))
    }
    const observer=new ResizeObserver(resize);observer.observe(canvas);resize()
    const move=(event:PointerEvent)=>{
      const rect=host.getBoundingClientRect()
      px=(event.clientX-(rect.left+rect.width/2))*.045
      py=(event.clientY-(rect.top+rect.height/2))*.045
    }
    const frame=(now:number)=>{
      if(document.hidden)return
      raf=requestAnimationFrame(frame)
      if(now-last<1000/fps-1)return
      const elapsed=Math.min(42,now-last||16)
      last=now;ox+=(px-ox)*.07;oy+=(py-oy)*.07
      const w=canvas.width,h=canvas.height
      ctx.clearRect(0,0,w,h)
      for(const star of stars){
        star.z-=elapsed*.00009
        if(star.z<.12)star.z=2.1
        const x=w*.55+star.x*w*.13/star.z+ox,y=h*.5+star.y*h*.14/star.z+oy
        if(x<0||y<0||x>w||y>h)continue
        const size=Math.min(2.4,.4/star.z)
        ctx.fillStyle='hsla('+star.hue+',94%,82%,'+Math.min(.7,.19/star.z)+')'
        ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill()
      }
    }
    const listen=()=>{cancelAnimationFrame(raf);if(!document.hidden)raf=requestAnimationFrame(frame)}
    host.addEventListener('pointermove',move,{passive:true})
    document.addEventListener('visibilitychange',listen)
    listen()
    return ()=>{cancelAnimationFrame(raf);observer.disconnect();host.removeEventListener('pointermove',move);document.removeEventListener('visibilitychange',listen)}
  },[fps])
  return <canvas ref={ref} className="space-field" aria-hidden="true"/>
}
