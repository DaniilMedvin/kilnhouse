import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describe, lump, pull, RINGS, shaped } from './clay.ts'

test('стенка тянется к пальцу, а далёкие кольца почти не двигаются', () => {
  const clay = shaped('vase')
  const foot = clay.radius[0]
  for (let i = 0; i < 60; i++) pull(clay, 0.8, 1.1, 0, 1 / 60)
  assert.ok(clay.radius[Math.round(0.8 * (RINGS - 1))] > 0.9)
  assert.ok(Math.abs(clay.radius[0] - foot) < 0.08)
})

test('вверх значит выше и тоньше', () => {
  const clay = lump()
  const base = clay.radius[5]
  for (let i = 0; i < 40; i++) pull(clay, 1, clay.radius[RINGS - 1], 0.03, 1 / 60)
  assert.ok(clay.height > 1.8)
  assert.ok(clay.radius[5] < base)
})

test('как ни дёргай, форма остаётся в границах и без складок', () => {
  const clay = lump()
  for (let i = 0; i < 3000; i++) pull(clay, (i * 37 % 100) / 100, i % 2 ? 9 : -9, i % 3 ? 0.4 : -0.5, 1 / 20)
  assert.ok(clay.height >= 0.6 && clay.height <= 3)
  clay.radius.forEach((r, i) => {
    assert.ok(r >= 0.16 && r <= 1.31, `радиус ${r}`)
    if (i) assert.ok(Math.abs(r - clay.radius[i - 1]) < 0.09)
  })
})

test('названия готовых форм', () => {
  assert.equal(describe(shaped('mug')).name, 'чашка')
  assert.equal(describe(shaped('bowl')).name, 'миска')
  assert.equal(describe(shaped('vase')).name, 'ваза')
  assert.equal(describe({ ...shaped('mug'), height: 2 }).name, 'ваза')
  assert.equal(describe(shaped('vase')).height, 23)
})
