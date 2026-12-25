const works = [
  { img: 'w-cups', alt: 'Стопка кривых чашек с большими ручками' },
  { img: 'w-green', alt: 'Бутыли в зелёной и голубой глазури' },
  { img: 'w-bottle', alt: 'Белая бутыль и две пиалы с пятнами глазури' },
  { img: 'w-tumblers', alt: 'Стаканы, наполовину покрытые глазурью' },
  { img: 'w-row', alt: 'Ряд ваз разной формы на полке' },
]

export default function Works() {
  return (
    <section className="works" id="works">
      <div className="wrap">
        <h2>Кривая чашка здесь считается удачной</h2>
        <p className="lead">Ровную можно купить в&nbsp;любом магазине. А&nbsp;эту слепили вы, и&nbsp;у&nbsp;неё есть вмятина от&nbsp;вашего пальца.</p>
        <ul>{works.map((w) => <li key={w.img}><img src={`img/${w.img}.webp`} alt={w.alt} width="1400" height="1050" loading="lazy" /></li>)}</ul>
      </div>
    </section>
  )
}
