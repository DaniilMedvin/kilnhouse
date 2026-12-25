import Logo from './Logo.tsx'

export default function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <Logo />
        <p>Полтава, Подол<br />Во&nbsp;дворе с&nbsp;кирпичной трубой</p>
        <p>Среда–воскресенье, 10:00–22:00<br /><a href="mailto:hello@kilnhouse.example">hello@kilnhouse.example</a></p>
        <p>Учебный проект: мастерская, цены и&nbsp;расписание вымышлены. Фотографии с&nbsp;Unsplash.</p>
      </div>
    </footer>
  )
}
