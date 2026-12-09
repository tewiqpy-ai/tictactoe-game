import Phaser from 'phaser'
import { colors, type Board, type Frame, type Level } from '../engine/types.ts'
import type { Settings } from '../state/economy.ts'

const SIZE=630
const particleColors=[0xff597b,0x71c8ff,0x6cffbb,0xffd667,0xc59cff,0xffb285,0x58f3e8]
const specialMarks={row:'━',column:'┃',bomb:'✦',nova:'✷',drone:'◇',pulse:'✧',artifact:'◆',star:'★',capsule:'▣',core:'◉'}
const layerColors={frost:0xa8e5ff,rock:0xb6a5bf,dust:0xd9a276,cloud:0xfff0ac,heat:0xff9a64,plasma:0xff875f,ring:0xf7cb7f}

export function mountBoard(parent:HTMLElement,level:Level,settings:Settings,first:Board,onReady:()=>void) {
  let paint=(board:Board,frame?:Frame,duration=0)=>{ pending={board,frame,duration} }
  let pending:{board:Board;frame?:Frame;duration:number}={board:first,duration:0}
  const n=level.size, width=SIZE/n
  const position=(i:number)=>({x:(i%n+.5)*width,y:(Math.floor(i/n)+.5)*width})
  class Field extends Phaser.Scene {
    private pieces?:Map<number,{image:Phaser.GameObjects.Image;tag:Phaser.GameObjects.Text;index:number}>
    update(time:number) {
      if(settings.reduced||settings.quality==='low'||!this.pieces||document.hidden)return
      for(const [id,piece] of this.pieces) piece.image.angle=Math.sin(time*.00115+id*.53)*1.5
    }
    preload() { this.load.spritesheet('gems',import.meta.env.BASE_URL+'art/board-atlas.webp',{frameWidth:112,frameHeight:112}) }
    create() {
      const tiles=this.add.graphics(), overlay=this.add.graphics().setDepth(4)
      const sprites=new Map<number,{image:Phaser.GameObjects.Image;tag:Phaser.GameObjects.Text;index:number}>()
      this.pieces=sprites
      const pool=Array.from({length:settings.quality==='high'?72:36},()=>this.add.circle(0,0,3,0xffffff).setVisible(false).setDepth(9))
      let particle=0
      for (let i=0;i<n*n;i++){
        if (level.mask[Math.floor(i/n)][i%n]!=='1') continue
        const {x,y}=position(i), q=width*.46
        tiles.fillStyle(settings.contrast ? 0x142447 : i%2 ? 0x102343 : 0x152951,.94)
        tiles.fillRoundedRect(x-q,y-q,q*2,q*2,width*.12)
        tiles.lineStyle(1,0x6db8ef,.14);tiles.strokeRoundedRect(x-q,y-q,q*2,q*2,width*.12)
      }
      paint=(board,frame,duration=0)=>{
        const animate=duration>0 && !!frame
        const living=new Set<number>()
        overlay.clear()
        for(const [a,b] of level.portals ?? []) for(const i of [a,b]){
          const {x,y}=position(i);overlay.lineStyle(2,0xa497ff,.74);overlay.strokeCircle(x,y,width*.42)
        }
        for(const [i,layer] of board.layers.entries()){
          if(!layer) continue
          const {x,y}=position(i),q=width*.44,col=layer.kind==='heat'&&board.turns%2===0 ? 0xffe1a0 : layerColors[layer.kind]
          overlay.fillStyle(col,layer.kind==='rock' ? .43 : .15)
          overlay.fillRoundedRect(x-q,y-q,2*q,2*q,width*.12)
          overlay.lineStyle(layer.hp+1,col,.58);overlay.strokeRoundedRect(x-q,y-q,2*q,2*q,width*.12)
          if (layer.kind==='rock') {
            overlay.fillStyle(col,.86);overlay.fillPoints([{x:x-q*.65,y:y+q*.5},{x:x-q*.8,y:y-q*.05},{x:x-q*.24,y:y-q*.62},{x:x+q*.47,y:y-q*.57},{x:x+q*.78,y:y+q*.37},{x:x+q*.25,y:y+q*.68}],true)
          }
          for(let dot=0;dot<layer.hp;dot++) { overlay.fillStyle(col,1);overlay.fillCircle(x-width*.26+dot*width*.11,y+width*.29,width*.025) }
        }
        board.cells.forEach((g,i)=>{
          if(!g) return
          const {x,y}=position(i), h=width*(g.cargo?.length ? .77 : .93)
          living.add(g.id)
          let s=sprites.get(g.id)
          if(!s){
            const originY=frame?.kind==='drop' && animate ? y+(level.gravity?.includes(i%n) ? width : -width)*.75 : y
            const image=this.add.image(x,originY,'gems',colors.indexOf(g.color)).setDepth(2).setDisplaySize(h,h)
            const tag=this.add.text(x,originY,'',{fontFamily:'Arial',fontSize:Math.floor(width*.34),fontStyle:'bold',color:'#ffffff',stroke:'#182443',strokeThickness:4}).setOrigin(.5).setDepth(6)
            s={image,tag,index:i};sprites.set(g.id,s)
          }
          const marker=g.cargo || g.special
          s.tag.setText(marker ? specialMarks[marker] : '')
          this.tweens.killTweensOf([s.image,s.tag])
          if(!animate) {s.image.setPosition(x,y);s.tag.setPosition(x,y)}
          else this.tweens.add({targets:[s.image,s.tag],x,y,duration:duration*.8,ease:frame.kind==='drop'?'Back.Out':'Sine.InOut'})
          s.index=i
        })
        for(const [id,s] of sprites){
          if(living.has(id)) continue
          sprites.delete(id)
          s.tag.destroy()
          if(!animate) s.image.destroy()
          else this.tweens.add({targets:s.image,alpha:0,scaleX:s.image.scaleX*.44,scaleY:s.image.scaleY*.44,duration:duration*.72,onComplete:()=>s.image.destroy()})
          if(!animate || settings.quality==='low' || frame?.kind!=='clear') continue
          const {x,y}=position(s.index)
          const count=settings.quality==='high'?6:3
          for(let p=0;p<count;p++) {
            const dot=pool[particle++%pool.length]
            this.tweens.killTweensOf(dot)
            dot.setPosition(x,y).setAlpha(.9).setFillStyle(particleColors[Number(s.image.frame.name)] ?? 0xffffff).setVisible(true)
            const angle=(s.index*2.39+p*2.4), radius=width*(.28+(p%3)*.14)
            this.tweens.add({targets:dot,x:x+Math.cos(angle)*radius,y:y+Math.sin(angle)*radius,alpha:0,duration,onComplete:()=>{dot.setVisible(false)}})
          }
        }
      }
      paint(pending.board,pending.frame,pending.duration)
      onReady()
    }
  }
  const game=new Phaser.Game({type:settings.quality==='low'?Phaser.CANVAS:Phaser.AUTO,parent,width:SIZE,height:SIZE,transparent:true,
    banner:false,audio:{noAudio:true},input:{keyboard:false,mouse:false,touch:false,gamepad:false},
    render:{antialias:true,powerPreference:'low-power'},fps:{target:settings.fps,limit:settings.fps},scene:Field})
  const changeVisibility=()=>document.hidden ? game.loop.sleep() : game.loop.wake()
  document.addEventListener('visibilitychange',changeVisibility)
  return { paint:(board:Board,frame?:Frame,duration?:number)=>paint(board,frame,duration), destroy:()=>{document.removeEventListener('visibilitychange',changeVisibility);game.destroy(true)} }
}
