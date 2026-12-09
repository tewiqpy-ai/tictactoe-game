import type { Frame } from '../engine/types.ts'

const timings = {
  swap: { desktop: 155, touch: 220 },
  revert: { desktop: 165, touch: 235 },
  clear: { desktop: 225, touch: 315 },
  drop: { desktop: 235, touch: 325 },
  shuffle: { desktop: 250, touch: 320 },
} satisfies Record<Frame['kind'], { desktop: number; touch: number }>

export function motionDuration(kind: Frame['kind'], touch: boolean) {
  return timings[kind][touch ? 'touch' : 'desktop']
}
