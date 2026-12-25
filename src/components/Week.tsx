import { days, lessonOf, seats, slots, type Slot } from '../data/studio.ts'

interface Props {
  chosen: Slot | null
  onPick: (slot: Slot) => void
}

export default function Week({ chosen, onPick }: Props) {
  return (
    <section className="week" id="week">
      <div className="wrap">
        <h2>Обычная неделя</h2>
        <p className="lead">Нажмите на&nbsp;время, и&nbsp;оно попадёт в&nbsp;запись. В&nbsp;понедельник и&nbsp;вторник закрыто: печь остывает.</p>
        <ol>
          {days.map((day) => (
            <li key={day}>
              <h3>{day}</h3>
              {slots.filter((s) => s.day === day).map((s) => (
                <button key={s.id} disabled={!s.left} aria-pressed={chosen?.id === s.id} onClick={() => onPick(s)}>
                  <b>{s.time}</b>
                  <span>{lessonOf(s.lesson).name}</span>
                  <small>{seats(s)}</small>
                </button>
              ))}
            </li>
          ))}
        </ol>
        <p className="next" role="status">{chosen && <>{chosen.day}, {chosen.time}. {lessonOf(chosen.lesson).name}. <a className="btn" href="#book">Оставить контакты</a></>}</p>
      </div>
    </section>
  )
}
