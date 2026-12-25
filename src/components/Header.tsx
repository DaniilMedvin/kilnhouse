import { useRef } from 'react'
import Logo from './Logo.tsx'

const links = [
  { href: '#lessons', text: 'Занятия' },
  { href: '#week', text: 'Расписание' },
  { href: '#works', text: 'Работы' },
]

export default function Header() {
  const menu = useRef<HTMLElement>(null)

  return (
    <header className="head wrap">
      <a className="home" href="#top" aria-label="Kilnhouse, в начало"><Logo /></a>
      <nav aria-label="Разделы">{links.map((l) => <a key={l.href} href={l.href}>{l.text}</a>)}</nav>
      <a className="btn sign" href="#book">Записаться</a>
      <button className="burger" popoverTarget="menu">Меню</button>
      <nav id="menu" ref={menu} popover="auto" aria-label="Меню" onClick={() => menu.current?.hidePopover()}>
        {links.map((l) => <a key={l.href} href={l.href}>{l.text}</a>)}
        <a href="#book">Записаться</a>
      </nav>
    </header>
  )
}
