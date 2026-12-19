// The full front-desk PIN write flow is covered when the members plan adds the first staff-level write; server-side PIN rules are in src/server/auth/pin.test.ts.
import { expect, test, type Page } from '@playwright/test'
import { people, signInAs } from './identity.ts'

const staffRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

test.describe('owner login', () => {
  signInAs(people.owner)

  test('edits a staff name with no PIN dialog; the log shows the owner as the actor', async ({
    page,
  }) => {
    await page.goto('/staff')
    await staffRow(page, 'Paolo Reyes').getByRole('button', { name: 'Edit' }).click()
    await page.getByLabel('Name').fill('Paolo R. Reyes')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(staffRow(page, 'Paolo R. Reyes')).toBeVisible()
    await expect(page.getByText('Who is making this change?')).toHaveCount(0)

    await page.goto('/activity')
    await page.getByLabel('Action').selectOption('staff.update')
    const latest = page.getByRole('row').nth(1)
    await expect(latest).toContainText('Owen Owner')
    await expect(latest).toContainText('Staff: Paolo R. Reyes')
    await expect(latest).not.toContainText('via')
  })

  test('shows a front-desk change as the person "via" the front-desk account', async ({ page }) => {
    // Row from e2e/seed.sql: no foundation route lets the front desk write yet.
    await page.goto('/activity')
    await page.getByLabel('Person').selectOption({ label: 'Maria Santos' })
    await expect(page.getByRole('row').nth(1)).toContainText('Maria Santos via Front Desk')
  })
})
