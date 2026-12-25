const steps = [
  { img: 'p-wet', when: 'День 1', name: 'Сырая', text: 'Чашу срезают с круга струной. Она мягкая, как масло, и помнит каждый палец.' },
  { img: 'p-dry', when: 'Дни 2–7', name: 'Сухая', text: 'Неделю стоит на полке и светлеет. Торопить нельзя, иначе треснет.' },
  { img: 'p-bisque', when: 'День 8, 950 °C', name: 'После первого обжига', text: 'Стала твёрдой и пористой. Теперь она впитает глазурь.' },
  { img: 'p-glazed', when: 'День 12, 1220 °C', name: 'Готовая', text: 'Глазурь расплавилась в стекло. Можно наливать чай.' },
]

export default function Journey() {
  return (
    <section className="journey" id="journey">
      <div className="wrap">
        <h2>Двенадцать дней одной чаши</h2>
        <ol>
          {steps.map((s) => (
            <li key={s.img}>
              <img src={`img/${s.img}.webp`} alt={`Чаша: ${s.name.toLowerCase()}`} width="800" height="800" loading="lazy" />
              <p className="when">{s.when}</p>
              <h3>{s.name}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
