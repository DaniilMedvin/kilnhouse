import { useState } from 'react'
import { lessons, money } from '../data/studio.ts'

const pictures: Record<string, { img: string; alt: string }> = {
  try: { img: 'try', alt: 'Руки в шликере открывают ком глины на круге' },
  pair: { img: 'w-jugs', alt: 'Семь терракотовых кувшинов разного размера' },
  course: { img: 'course', alt: 'Мастер вытягивает горлышко кувшина' },
  team: { img: 'w-plates', alt: 'Стопки голубых и чёрных тарелок на деревянной полке' },
  rent: { img: 'rent', alt: 'Гончарный круг, вёдра с водой, скребки и губка' },
}

export default function Lessons({ onPick }: { onPick: (id: string) => void }) {
  const [open, setOpen] = useState(lessons[0])

  return (
    <section className="lessons" id="lessons">
      <div className="wrap">
        <h2>Занятия и&nbsp;цены</h2>
        <ul>
          {lessons.map((l) => (
            <li key={l.id} className={l === open ? 'on' : undefined}>
              <h3><button aria-expanded={l === open} onClick={() => setOpen(l)}><span>{l.name}</span><b>{money(l.price)}</b></button></h3>
              {l === open && (
                <div className="more">
                  <p>{l.text}</p>
                  <p className="facts">{l.facts}, цена {l.unit}</p>
                  <a className="btn" href="#book" onClick={() => onPick(l.id)}>Записаться</a>
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="photo"><img key={open.id} src={`img/${pictures[open.id].img}.webp`} alt={pictures[open.id].alt} width="1400" height="1050" loading="lazy" /></div>
      </div>
    </section>
  )
}
