import { expect, test } from '@playwright/test'

test('app loads and the API answers', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Gym Management' })).toBeVisible()
  const res = await request.get('/api/health')
  expect(await res.json()).toEqual({ ok: true })
})
