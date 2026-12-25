/** Глина на круге: радиус каждого кольца от основания до края. Единица длины — 10 см */
export interface Clay {
  height: number
  radius: number[]
  /** Насколько кольцо ушло от центра: из-за этого чашка выходит кривой */
  drift: number[]
  /** Следы пальцев, 0–1 */
  touch: number[]
}

export type Shape = 'mug' | 'bowl' | 'vase'

export const RINGS = 90
export const WALL = 0.075
const MIN = 0.17
const MAX = 1.3
const LOW = 0.6
const TALL = 3
/** На сколько соседние кольца могут отличаться, иначе стенка сложится */
const STEEP = 0.075

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const rings = (fn: (t: number) => number) => Array.from({ length: RINGS }, (_, i) => fn(i / (RINGS - 1)))

const profiles: Record<Shape, [height: number, radius: (t: number) => number]> = {
  mug: [1.25, (t) => 0.56 + 0.05 * Math.sin(t * Math.PI) + 0.02 * t],
  bowl: [0.85, (t) => 0.42 + 0.72 * Math.sin(t * 1.45) ** 0.9],
  vase: [2.3, (t) => 0.4 + 0.46 * Math.sin(t ** 0.85 * Math.PI) ** 1.4 + 0.2 * t ** 9],
}

export function shaped(shape: Shape): Clay {
  const [height, radius] = profiles[shape]
  return { height, radius: rings(radius), drift: rings(() => 0), touch: rings(() => 0.5) }
}

/** Отцентрованный ком, с которого начинается лепка */
export const lump = (): Clay => ({ height: 1.05, radius: rings((t) => 0.78 - 0.2 * t ** 3), drift: rings(() => 0), touch: rings(() => 0.3) })

/** Тянет стенку к радиусу reach на высоте at (0–1) и поднимает или осаживает её на lift. Меняет глину на месте */
export function pull(clay: Clay, at: number, reach: number, lift: number, dt: number) {
  const { radius, drift, touch } = clay
  const before = clay.height
  clay.height = clamp(before + lift * at, LOW, TALL)
  // глины столько же: выше значит тоньше
  const thin = Math.sqrt(before / clay.height) ** 0.8
  const center = Math.round(clamp(at, 0, 1) * (RINGS - 1))
  const step = (clamp(reach, MIN, MAX) - radius[center]) * (1 - Math.exp(-dt * 7))
  const width = 0.24 / clay.height
  for (let i = 0; i < RINGS; i++) {
    const near = Math.exp(-(((i / (RINGS - 1) - at) / width) ** 2))
    radius[i] = clamp(radius[i] * thin + step * near, MIN, MAX)
    touch[i] = clamp(touch[i] + near * dt * 1.6, 0, 1)
    // резкое движение сбивает центр, спокойная рука его возвращает
    drift[i] = clamp(drift[i] + near * (Math.abs(step) * 0.12 - dt * 0.012), 0, 0.035)
  }
  for (let i = 1; i < RINGS; i++) radius[i] = clamp(radius[i], radius[i - 1] - STEEP, radius[i - 1] + STEEP)
  for (let i = RINGS - 2; i >= 0; i--) radius[i] = clamp(radius[i], radius[i + 1] - STEEP, radius[i + 1] + STEEP)
  for (let pass = 0; pass < 2; pass++) {
    let prev = radius[0]
    for (let i = 1; i < RINGS - 1; i++) {
      const now = radius[i]
      radius[i] = now + ((prev + radius[i + 1]) / 2 - now) * 0.35
      prev = now
    }
  }
}

export interface Pot {
  name: string
  /** Высота в сантиметрах */
  height: number
  crooked: boolean
  /** Половина силуэта для миниатюры: радиусы снизу вверх */
  outline: number[]
}

/** Чем стала глина: название по пропорциям, высота и силуэт */
export function describe(clay: Clay): Pot {
  const widest = Math.max(...clay.radius) * 2
  const ratio = clay.height / widest
  const mouth = clay.radius[RINGS - 1] * 2
  const name = ratio < 0.3 ? 'тарелка' : ratio < 0.8 ? 'миска' : clay.height < 1.6 && ratio < 1.35 && mouth > widest * 0.7 ? 'чашка' : ratio > 2.1 && mouth < widest * 0.62 ? 'бутыль' : 'ваза'
  return {
    name,
    height: Math.round(clay.height * 10),
    crooked: Math.max(...clay.drift) > 0.012,
    outline: clay.radius.filter((_, i) => i % 8 === 0 || i === RINGS - 1),
  }
}
