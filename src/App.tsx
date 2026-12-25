import { useState } from 'react'
import Booking from './components/Booking.tsx'
import Footer from './components/Footer.tsx'
import Header from './components/Header.tsx'
import Hero from './components/Hero.tsx'
import Journey from './components/Journey.tsx'
import Lessons from './components/Lessons.tsx'
import Week from './components/Week.tsx'
import Works from './components/Works.tsx'
import type { Slot } from './data/studio.ts'
import type { Made } from './components/PotIcon.tsx'

export default function App() {
  const [lesson, setLesson] = useState('try')
  const [slot, setSlot] = useState<Slot | null>(null)
  const [made, setMade] = useState<Made | null>(null)

  function pickLesson(id: string) {
    setLesson(id)
    if (slot?.lesson !== id) setSlot(null)
  }

  function pickSlot(next: Slot) {
    setLesson(next.lesson)
    setSlot(next)
  }

  return (
    <>
      <a className="skip" href="#main">К содержанию</a>
      <Header />
      <main id="main">
        <Hero onMade={setMade} />
        <Journey />
        <Lessons onPick={pickLesson} />
        <Week chosen={slot} onPick={pickSlot} />
        <Works />
        <Booking lesson={lesson} slot={slot} made={made} onLesson={pickLesson} onSlot={pickSlot} onForget={() => setMade(null)} />
      </main>
      <Footer />
    </>
  )
}
