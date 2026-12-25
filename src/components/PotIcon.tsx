import type { Glaze } from '../data/studio.ts'
import type { Pot } from '../scene/clay.ts'

export interface Made extends Pot {
  glaze: Glaze
}

/** Силуэт вещи, которую посетитель слепил сам */
export default function PotIcon({ made }: { made: Made }) {
  const { outline, height } = made
  const top = outline.length - 1
  const at = (r: number, i: number) => `${(r * 10).toFixed(1)} ${(-height * (i / top)).toFixed(1)}`
  const right = outline.map(at)
  const left = outline.map((r, i) => at(-r, i)).reverse()
  const wide = Math.max(...outline) * 10 + 1
  return (
    <svg className="pot" viewBox={`${-wide} ${-height - 2} ${wide * 2} ${height + 3}`} aria-hidden="true">
      <path d={`M${right.join('L')}L${left.join('L')}Z`} fill={made.glaze.color} stroke="#0003" strokeWidth=".4" />
      <ellipse cy={-height} rx={outline[top] * 10} ry="1.1" fill="#0005" />
    </svg>
  )
}
