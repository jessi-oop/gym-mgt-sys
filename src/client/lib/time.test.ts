import { expect, it } from 'vitest'
import { manilaTime } from './time'

it('shows a SQLite UTC time in Manila (UTC+8), across midnight', () => {
  const shown = manilaTime('2026-12-19 17:30:00')
  expect(shown).toMatch(/Dec 20, 2026/)
  expect(shown).toMatch(/1:30/)
})
