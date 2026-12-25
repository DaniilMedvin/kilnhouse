import { plural } from '../utils/plural.ts'

export interface Lesson {
  id: string
  name: string
  price: number
  unit: string
  facts: string
  text: string
}

export const money = (value: number) => `${value.toLocaleString('ru-RU')} ₴`

export const lessons: Lesson[] = [
  { id: 'try', name: 'Первый раз за кругом', price: 650, unit: 'с человека', facts: '2 часа, до шести человек', text: 'Мастер рядом всё время. Слепите две-три вещи и выберете одну, её мы обожжём и покроем глазурью.' },
  { id: 'pair', name: 'Круг на двоих', price: 1200, unit: 'за пару', facts: '2 часа, вечером', text: 'Один круг и один ком глины на двоих. Ссориться из-за формы разрешается.' },
  { id: 'course', name: 'Курс для новичков', price: 3600, unit: 'за шесть занятий', facts: '6 раз по 2 часа, до восьми человек', text: 'От центровки до собственной глазури. К концу курса у вас будет набор посуды, который не стыдно поставить на стол.' },
  { id: 'team', name: 'Вечер для команды', price: 520, unit: 'с человека', facts: '3 часа, от шести до четырнадцати человек', text: 'Закрываем мастерскую только для вас. Чай, фартуки и терпение наши.' },
  { id: 'rent', name: 'Место у круга', price: 180, unit: 'за час', facts: 'для тех, кто уже умеет', text: 'Круг, инструменты и полка для сушки. Глина 90 ₴ за килограмм, обжиг считаем по высоте вещи.' },
]

export const lessonOf = (id: string) => lessons.find((l) => l.id === id)!

export interface Slot {
  id: string
  day: string
  time: string
  lesson: string
  left: number
}

export const seats = ({ lesson, left }: Slot) => (!left ? 'мест нет' : lesson === 'team' ? 'вечер свободен' : `${left} ${plural(left, 'место', 'места', 'мест')}`)

const slot = (day: string, time: string, lesson: string, left: number): Slot => ({ id: `${day} ${time}`, day, time, lesson, left })

/** Обычная неделя: понедельник и вторник мастерская закрыта, печь остывает */
export const days = ['Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
export const slots: Slot[] = [
  slot('Среда', '11:00', 'rent', 4),
  slot('Среда', '18:30', 'try', 2),
  slot('Четверг', '11:00', 'rent', 5),
  slot('Четверг', '18:30', 'course', 3),
  slot('Пятница', '16:00', 'try', 4),
  slot('Пятница', '19:00', 'pair', 1),
  slot('Суббота', '10:00', 'try', 0),
  slot('Суббота', '13:00', 'try', 3),
  slot('Суббота', '17:00', 'team', 1),
  slot('Суббота', '20:30', 'pair', 2),
  slot('Воскресенье', '11:00', 'course', 5),
  slot('Воскресенье', '15:00', 'try', 6),
  slot('Воскресенье', '18:00', 'rent', 3),
]

export interface Glaze {
  id: string
  name: string
  color: string
}

export const glazes: Glaze[] = [
  { id: 'cobalt', name: 'Кобальт', color: '#1b3fb5' },
  { id: 'celadon', name: 'Селадон', color: '#7fae95' },
  { id: 'milk', name: 'Молочная', color: '#e9e2d2' },
  { id: 'honey', name: 'Медовая', color: '#c67a1c' },
  { id: 'soot', name: 'Сажа', color: '#23211f' },
]
