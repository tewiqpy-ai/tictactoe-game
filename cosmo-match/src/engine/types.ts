export const colors = ['ruby', 'ice', 'emerald', 'gold', 'violet', 'planet', 'energy'] as const
export type Color = typeof colors[number]
export type Special = 'row' | 'column' | 'bomb' | 'nova' | 'drone' | 'pulse'
export type Block = 'frost' | 'rock' | 'dust' | 'cloud' | 'heat' | 'plasma' | 'ring'
export type GoalKey = 'score' | 'frost' | 'rock' | 'dust' | 'cloud' | 'heat' | 'plasma' | 'ring' | 'capsule' | 'artifact' | 'star' | 'core' | 'charge' | 'portal' | Color
export type Goal = { key: GoalKey; target: number }
export type Layer = { kind: Block; hp: number }
export type Gem = { id: number; color: Color; special?: Special; cargo?: 'capsule' | 'artifact' | 'star' | 'core' }
export type Difficulty = 'normal' | 'hard' | 'expert' | 'final'
export type Level = {
  id: number; planet: number; seed: number; size: number; moves: number; mask: string[];
  palette: Color[]; layers: (Layer & { at: number })[]; cargo: { at: number; kind: NonNullable<Gem['cargo']> }[];
  goals: Goal[]; thresholds: [number, number, number]; difficulty: Difficulty; reward: number;
  gravity?: number[]; portals?: [number, number][]; weather?: 'vortex' | 'storm' | 'spread' | 'heat';
  tutorial?: 'swap' | 'frost' | 'rocket' | 'drone' | 'nova' | 'bomb' | 'chapter'
}
export type Board = {
  cells: (Gem | null)[]; layers: (Layer | null)[]; rng: number; nextId: number;
  moves: number; turns: number; total: Partial<Record<GoalKey, number>>;
  bestCombo: number; matched: number; rockets: number; bombs: number; combos: number; boosters: number;
}
export type Frame = { kind: 'swap' | 'revert' | 'clear' | 'drop' | 'shuffle'; board: Board; removed?: number[]; combo?: number }
export type Turn = { board: Board; frames: Frame[]; valid: boolean }
export type Booster = 'bomb' | 'rocket' | 'nova' | 'moves3' | 'moves5' | 'hammer' | 'laser' | 'shift' | 'shuffle' | 'impulse' | 'time'
export const boosterKeys: Booster[] = ['bomb','rocket','nova','moves3','moves5','hammer','laser','shift','shuffle','impulse','time']
