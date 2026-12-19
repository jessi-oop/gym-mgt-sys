import { expect, test } from '@playwright/test'
import { people, signInAs } from './identity.ts'

test.describe('unknown email', () => {
  signInAs(people.unknown)

  test('sees Not authorised', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Not authorised' })).toBeVisible()
  })
})

test.describe('staff login', () => {
  signInAs(people.maria)

  test('has no owner menu items and gets "Owner only" on a direct URL', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Maria Santos').first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Staff' })).toHaveCount(0)
    for (const path of ['/staff', '/devices', '/activity']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: 'Owner only' })).toBeVisible()
    }
  })
})
