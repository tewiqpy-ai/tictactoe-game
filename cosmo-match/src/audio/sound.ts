import { worlds } from '../engine/campaign.ts'
import type { Settings } from '../state/economy.ts'

let audio: AudioContext | undefined, music: GainNode | undefined, effects: GainNode | undefined
let timer=0, step=0, active=-2, finale=false, backgrounded=false
let settings:Pick<Settings,'music'|'effects'>={music:.4,effects:.65}
const motifs = [
  [0,7,10,14,12,7,3,7],[0,2,7,9,14,9,5,2],[0,4,9,11,16,11,9,4],[0,7,12,16,19,16,11,7],
  [0,3,5,10,12,15,12,5],[0,1,7,8,12,8,7,1],[0,4,7,14,16,12,9,7],[0,3,8,10,15,12,10,8],
  [0,2,5,7,12,14,12,7],[0,4,7,12,16,19,24,19],
]
const hz = (note:number)=>440*2**((note-69)/12)
function tone(out:GainNode|undefined,note:number,delay=0,length=.25,volume=.09,type:OscillatorType='sine') {
  if (!audio || !out || backgrounded) return
  const osc=audio.createOscillator(), envelope=audio.createGain(), start=audio.currentTime+delay
  osc.frequency.value=hz(note); osc.type=type
  envelope.gain.setValueAtTime(.0001,start)
  envelope.gain.exponentialRampToValueAtTime(volume,start+.026)
  envelope.gain.exponentialRampToValueAtTime(.0001,start+length)
  osc.connect(envelope).connect(out)
  osc.start(start); osc.stop(start+length)
}
function pulse() {
  if (!audio || audio.state!=='running' || backgrounded || !settings.music) return
  const world = Math.max(0,active), motif=motifs[world]
  const root=active<0 ? 48 : worlds[world].music
  const offset=motif[step%motif.length]+(finale && step%8>=4 ? 5 : 0)
  if (step%4===0) {
    tone(music,root-12,0,2.4,.11)
    tone(music,root+(finale ? 3 : 7),.12,2.4,.035,'triangle')
  }
  tone(music,root+offset,0,finale ? .55 : 1.15,.06,step%3===0 ? 'triangle':'sine')
  if (finale) tone(music,root+offset+12,.18,.52,.025,'triangle')
  step++
}
export function unlockSound() {
  if (!window.AudioContext) return
  if (!audio) {
    audio=new AudioContext()
    music=audio.createGain(); music.connect(audio.destination)
    effects=audio.createGain(); effects.connect(audio.destination)
    setVolume(settings)
  }
  if (audio.state==='suspended' && !backgrounded) void audio.resume().catch(()=>{})
}
export function setVolume(value:Pick<Settings,'music'|'effects'>) {
  settings=value
  if (music) music.gain.value=value.music*.7
  if (effects) effects.gain.value=value.effects*.7
}
export function playTheme(world=-1,isFinal=false) {
  if (active===world && finale===isFinal && timer) return
  active=world;finale=isFinal;step=0
  window.clearInterval(timer)
  timer=window.setInterval(pulse,isFinal ? 430 : 720)
}
export function visibility(hidden:boolean) {
  backgrounded=hidden
  if (hidden) void audio?.suspend().catch(()=>{})
  else void audio?.resume().catch(()=>{})
}
export function playEffect(event:'move'|'clear'|'combo'|'special'|'win'|'lose',value=1) {
  const sequences:Record<typeof event,number[]>={move:[53],clear:[68,75],combo:[62,69,76,81],special:[48,60,67,84],win:[60,64,67,72,76,84],lose:[64,57]}
  sequences[event].forEach((note,i)=>tone(effects,note+Math.min(7,value-1),i*(event==='win' ? .105 : .044),event==='win' ? .56 : .26,.12,i%3===0?'triangle':'sine'))
}
