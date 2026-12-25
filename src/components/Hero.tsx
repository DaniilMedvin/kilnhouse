import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { glazes } from '../data/studio.ts'
import type { Shape } from '../scene/clay.ts'
import type { Phase, Studio } from '../scene/studio.ts'
import type { Made } from './PotIcon.tsx'

// На телефоне лепки нет: ни three.js, ни сцена не загружаются
const PHONE = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)'

const shapes: { id: Shape; name: string }[] = [{ id: 'mug', name: 'Чашка' }, { id: 'bowl', name: 'Миска' }, { id: 'vase', name: 'Ваза' }]

const examples = [
  { img: 'ex-mug', name: 'Чашка', text: 'первое занятие' },
  { img: 'ex-bowl', name: 'Миска', text: 'второе или третье' },
  { img: 'ex-vase', name: 'Ваза', text: 'к концу курса' },
]

export default function Hero({ onMade }: { onMade: (made: Made) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const heat = useRef<HTMLElement>(null)
  const studio = useRef<Studio>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'still'>(() => (matchMedia(PHONE).matches ? 'still' : 'loading'))
  const [phase, setPhase] = useState<Phase>('shape')
  const [glaze, setGlaze] = useState(glazes[0])
  const [touched, setTouched] = useState(false)
  const [made, setMade] = useState<Made | null>(null)
  const finger = useRef(0.7)

  useEffect(() => {
    if (!canvas.current) return
    let gone = false
    let inView = true
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      studio.current?.setVisible(inView)
    })
    observer.observe(canvas.current)
    void (async () => {
      try {
        const { createStudio } = await import('../scene/studio.ts')
        if (gone) return
        studio.current = createStudio(canvas.current!, {
          onHeat(celsius, glow) {
            if (heat.current) heat.current.textContent = String(celsius)
            document.documentElement.style.setProperty('--glow', glow.toFixed(3))
          },
          onFired: () => setPhase('done'),
          onTouch: () => setTouched(true),
        })
        studio.current.setVisible(inView)
        setState('ready')
      } catch {
        if (!gone) setState('still')
      }
    })()
    return () => {
      gone = true
      observer.disconnect()
      studio.current?.dispose()
      document.documentElement.style.removeProperty('--glow')
      studio.current = null
    }
  }, [])

  function go(next: Phase) {
    setPhase(next)
    studio.current?.phase(next)
    if (next === 'shape') { studio.current?.form(null); setTouched(false) }
  }

  function burn() {
    const thing = { ...studio.current!.pot(), glaze }
    setMade(thing)
    onMade(thing)
    go('fire')
  }

  function keys(e: KeyboardEvent) {
    if (phase !== 'shape') return
    const wide = { ArrowLeft: -0.12, ArrowRight: 0.12 }[e.key] ?? 0
    const tall = { '+': 0.12, '=': 0.12, '-': -0.12 }[e.key] ?? 0
    const move = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key] ?? 0
    if (!wide && !tall && !move) return
    e.preventDefault()
    finger.current = Math.min(1, Math.max(0, finger.current + move))
    if (wide || tall) { studio.current?.nudge(tall ? 1 : finger.current, wide, tall); setTouched(true) }
  }

  return (
    <section className="hero" id="top" data-phase={phase} data-state={state}>
      {state !== 'still' && (
        <canvas ref={canvas} tabIndex={0} role="application" onKeyDown={keys}
          aria-label="Гончарный круг с глиной. Стрелки вверх и вниз двигают палец, влево и вправо сужают и расширяют стенку, плюс и минус меняют высоту." />
      )}
      <div className="wrap">
        <div className="say">
          <h1>Гончарная мастерская в&nbsp;Полтаве</h1>
          {state === 'still'
            ? <>
                <p>Первое занятие длится два&nbsp;часа и&nbsp;стоит 650&nbsp;₴. Глина, глазурь и&nbsp;обжиг уже в&nbsp;цене.</p>
                <a className="btn" href="#week">Выбрать занятие</a>
                <img className="alone" src="img/hero.webp" alt="Кобальтовая ваза на гончарном круге" width="1000" height="1000" fetchPriority="high" />
              </>
            : <div className="bench" key={phase}>
                {phase === 'shape' && <>
                  <p>Круг уже крутится. Потяните глину: в&nbsp;сторону стенка расширится, вверх вытянется.</p>
                  <div className="acts">
                    <button className="btn" disabled={state === 'loading'} onClick={() => go('glaze')}>К глазури</button>
                    <button className="btn line" disabled={state === 'loading'} onClick={() => { studio.current?.form(null); setTouched(false) }}>Новый ком</button>
                  </div>
                  <p className="quick">Или возьмите форму:{' '}
                    {shapes.map((s) => <button key={s.id} disabled={state === 'loading'} onClick={() => { studio.current?.form(s.id); setTouched(true) }}>{s.name}</button>)}
                  </p>
                </>}
                {phase === 'glaze' && <>
                  <p>До обжига глазурь бледная, как мел. Настоящий цвет появится в&nbsp;печи.</p>
                  <div className="glazes" role="group" aria-label="Глазурь">
                    {glazes.map((g) => <button key={g.id} aria-pressed={g === glaze} onClick={() => { setGlaze(g); studio.current?.glaze(g.color) }}><i style={{ background: g.color }} />{g.name}</button>)}
                  </div>
                  <div className="acts">
                    <button className="btn" onClick={burn}>Поставить в печь</button>
                    <button className="btn line" onClick={() => go('shape')}>Слепить заново</button>
                  </div>
                </>}
                {phase === 'fire' && <p className="heat"><b ref={heat}>20</b>&nbsp;°C <span>В&nbsp;настоящей печи это занимает почти сутки.</span></p>}
                {phase === 'done' && made && <>
                  <p role="status"><strong>{made.crooked ? 'Кривая' : 'Ровная'} {made.name}, {made.height}&nbsp;см.</strong> {made.crooked ? 'У нас это считается удачей.' : 'Подозрительно хорошо для первого раза.'} Добавили её в&nbsp;запись: покажете мастеру, и&nbsp;слепите такую&nbsp;же.</p>
                  <div className="acts">
                    <a className="btn" href="#week">Выбрать занятие</a>
                    <button className="btn line" onClick={() => go('shape')}>Слепить ещё</button>
                  </div>
                </>}
              </div>}
        </div>
        {state === 'ready' && phase === 'shape' && !touched && <p className="hint" aria-hidden="true">Потяните глину</p>}
      </div>
      {state === 'still' && (
        <ul className="examples wrap">
          {examples.map((e) => <li key={e.img}><img src={`img/${e.img}.webp`} alt="" width="600" height="750" loading="lazy" /><h2>{e.name}</h2><p>{e.text}</p></li>)}
        </ul>
      )}
    </section>
  )
}
