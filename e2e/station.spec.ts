import { expect, test } from '@playwright/test'
import { people, signInAs } from './identity.ts'

signInAs(people.owner)

test('pairs /station with a new device token, then shows it revoked', async ({ page, context }) => {
  await page.goto('/devices')
  await page.getByLabel('New device name').fill('Desk tablet')
  await page.getByRole('button', { name: 'Add device' }).click()
  await expect(page.getByText("You won't see it again")).toBeVisible()
  const token = (await page.getByTestId('device-token').textContent()) ?? ''
  expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)

  // The tablet: no Access login, only the token.
  const station = await context.newPage()
  await station.goto('/station')
  await station.getByLabel('Device token').fill(token)
  await station.getByRole('button', { name: 'Pair this device' }).click()
  await expect(station.getByRole('heading', { name: 'Paired as Desk tablet' })).toBeVisible()

  await page.getByRole('button', { name: 'Done' }).click()
  const row = page.getByRole('row').filter({ hasText: 'Desk tablet' })
  await row.getByRole('button', { name: 'Revoke' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click()
  await expect(row).toContainText('Revoked')

  // The token stays in the tablet's browser; a reload finds it refused.
  await station.reload()
  await expect(station.getByRole('heading', { name: /Revoked — ask the owner/ })).toBeVisible()
})
