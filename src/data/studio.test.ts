import assert from 'node:assert/strict'
import { test } from 'node:test'
import { days, lessons, slots } from './studio.ts'

test('расписание ссылается на существующие занятия и дни', () => {
  for (const s of slots) {
    assert.ok(lessons.some((l) => l.id === s.lesson), s.id)
    assert.ok(days.includes(s.day), s.id)
  }
  assert.equal(new Set(slots.map((s) => s.id)).size, slots.length)
})

test('на каждое занятие можно записаться', () => {
  for (const l of lessons) assert.ok(slots.some((s) => s.lesson === l.id && s.left > 0), l.id)
})
