export function random(seed: number) {
  let state = seed >>> 0 || 0x6a09e667
  return {
    next() {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      state >>>= 0
      return state / 4294967296
    },
    get state() { return state },
  }
}
