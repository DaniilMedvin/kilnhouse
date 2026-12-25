import { useRef, useState, type SubmitEvent } from 'react'
import { lessonOf, lessons, money, seats, slots, type Slot } from '../data/studio.ts'
import { validateRequest } from '../utils/validateRequest.ts'
import PotIcon, { type Made } from './PotIcon.tsx'

interface Props {
  lesson: string
  slot: Slot | null
  made: Made | null
  onLesson: (id: string) => void
  onSlot: (slot: Slot) => void
  onForget: () => void
}

export default function Booking({ lesson, slot, made, onLesson, onSlot, onForget }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [checked, setChecked] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const errors = checked ? validateRequest(name, phone) : {}
  const noSlot = checked && !slot
  const current = lessonOf(lesson)

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    const found = validateRequest(name, phone)
    setChecked(true)
    const bad = !slot ? 'slot' : found.name ? 'name' : found.phone ? 'phone' : null
    setAccepted(!bad)
    if (bad) form.current?.querySelector<HTMLElement>(`[name=${bad}]:not(:disabled)`)?.focus()
  }

  return (
    <section className="book" id="book">
      <div className="wrap">
        <div>
          <h2>Запись на&nbsp;занятие</h2>
          <p>Приходите в&nbsp;том, что не&nbsp;жалко: фартук спасает не&nbsp;от&nbsp;всего. Ногти лучше подстричь.</p>
          <dl>
            <div><dt>Где</dt><dd>Полтава, Подол, во&nbsp;дворе с&nbsp;кирпичной трубой</dd></div>
            <div><dt>Когда</dt><dd>Среда–воскресенье, 10:00&#8288;–&#8288;22:00</dd></div>
            <div><dt>Оплата</dt><dd>На&nbsp;месте</dd></div>
          </dl>
          {made && (
            <div className="mine">
              <PotIcon made={made} />
              <p><strong>Ваша {made.name}, {made.height}&nbsp;см</strong><br />Глазурь: {made.glaze.name.toLowerCase()}. Покажем её мастеру.<br /><button type="button" onClick={onForget}>Убрать из записи</button></p>
            </div>
          )}
        </div>
        <form ref={form} noValidate onSubmit={handleSubmit} onChange={() => setAccepted(false)}>
          <label className="full">
            Занятие
            <select value={lesson} onChange={(e) => onLesson(e.target.value)}>
              {lessons.map((l) => <option key={l.id} value={l.id}>{l.name}, {money(l.price)}</option>)}
            </select>
          </label>
          <fieldset className="full" aria-describedby="slot-error">
            <legend>День и&nbsp;время</legend>
            <div className="times">
              {slots.filter((s) => s.lesson === lesson).map((s) => (
                <label key={s.id}><input type="radio" name="slot" checked={slot?.id === s.id} disabled={!s.left} onChange={() => onSlot(s)} /><span>{s.day}<b>{s.time}</b><small>{seats(s)}</small></span></label>
              ))}
            </div>
            <span className="err" id="slot-error">{noSlot && 'Выберите, когда вам удобно'}</span>
          </fieldset>
          <label>
            Имя
            <input name="name" autoComplete="given-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby="name-error" />
            <span className="err" id="name-error">{errors.name}</span>
          </label>
          <label>
            Телефон
            <input name="phone" type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} aria-describedby="phone-error" />
            <span className="err" id="phone-error">{errors.phone}</span>
          </label>
          <div className="sum full">
            <p><b>{money(current.price)}</b> {current.unit}<br />{slot ? `${slot.day}, ${slot.time}` : current.facts}</p>
            <button className="btn">Записаться<svg viewBox="0 0 20 14" aria-hidden="true"><path d="M1 7h17M12 1l6 6-6 6" /></svg></button>
          </div>
          <p className="ok full" role="status">{accepted && 'Всё заполнено верно. Это демо-сайт, поэтому запись никуда не отправлена.'}</p>
        </form>
      </div>
    </section>
  )
}
