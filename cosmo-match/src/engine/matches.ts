import type { Board, Gem, Special } from './types.ts'

export type Match = { cells: Set<number>; anchor: number; special?: Special }
type Pattern = { indices: number[]; axis: 'row' | 'column' | 'square' }
export const matchColor = (gem?: Gem | null) => gem?.cargo || gem?.special === 'nova' ? undefined : gem?.color

export function sameAt(cells: Board['cells'], n: number, x: number, y: number, color: Gem['color']) {
  return x >= 0 && y >= 0 && x < n && y < n && matchColor(cells[y*n+x]) === color
}

export function matchesAt(cells: Board['cells'], n: number, index: number) {
  const color = matchColor(cells[index])
  if (!color) return false
  const x = index % n, y = Math.floor(index / n)
  const same = (dx: number, dy: number) => sameAt(cells, n, x+dx, y+dy, color)
  for (const [dx,dy] of [[1,0],[0,1]]) {
    const forward = same(dx,dy), back = same(-dx,-dy)
    if ((forward && (back || same(2*dx,2*dy))) || (back && same(-2*dx,-2*dy))) return true
  }
  for (const dx of [-1,1]) for (const dy of [-1,1]) if (same(dx,0) && same(0,dy) && same(dx,dy)) return true
  return false
}

export function findMatches(cells: Board['cells'], n: number, preferred: number[] = []): Match[] {
  const patterns: Pattern[] = []
  for (const axis of ['row','column'] as const) {
    for (let lane = 0; lane < n; lane++) {
      let run: number[] = []
      for (let i = 0; i <= n; i++) {
        const index = axis === 'row' ? lane*n+i : i*n+lane
        const color = i < n ? matchColor(cells[index]) : undefined
        if (!color || (run.length && matchColor(cells[run[0]]) !== color)) {
          if (run.length >= 3) patterns.push({ indices: run, axis })
          run = []
        }
        if (color) run.push(index)
      }
    }
  }
  for (let y = 0; y < n-1; y++) for (let x = 0; x < n-1; x++) {
    const i = y*n+x, color = matchColor(cells[i])
    if (color && [i+1,i+n,i+n+1].every(j => matchColor(cells[j]) === color)) {
      patterns.push({ indices: [i,i+1,i+n,i+n+1], axis: 'square' })
    }
  }
  const groups: { cells: Set<number>; patterns: Pattern[] }[] = []
  for (const pattern of patterns) {
    const touching = groups.filter(g => pattern.indices.some(i => g.cells.has(i)))
    const merged = { cells: new Set(pattern.indices), patterns: [pattern] }
    for (const group of touching) {
      group.cells.forEach(i => merged.cells.add(i))
      merged.patterns.push(...group.patterns)
      groups.splice(groups.indexOf(group), 1)
    }
    groups.push(merged)
  }
  return groups.map(({cells: hits, patterns: parts}) => {
    const lines = parts.filter(p => p.axis !== 'square')
    const longest = [...lines].sort((a,b) => b.indices.length-a.indices.length)[0]
    const junction = [...hits].find(i => lines.some(p => p.axis === 'row' && p.indices.includes(i)) && lines.some(p => p.axis === 'column' && p.indices.includes(i)))
    const special = hits.size >= 6 && parts.length > 1 ? 'pulse'
      : (longest?.indices.length ?? 0) >= 5 ? 'nova'
      : junction !== undefined ? 'bomb'
      : longest?.indices.length === 4 ? longest.axis as 'row' | 'column'
      : parts.some(p => p.axis === 'square') ? 'drone' : undefined
    const available = (i: number) => hits.has(i) && !cells[i]?.special
    const anchor = [...preferred, junction ?? -1, ...(longest ? [longest.indices[Math.floor(longest.indices.length/2)]] : []), ...hits].find(available)
    return { cells: hits, anchor: anchor ?? -1, special: anchor === undefined ? undefined : special }
  })
}
