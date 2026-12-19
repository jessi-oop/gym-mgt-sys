import { expect, test } from '@playwright/test'

test('app loads and the API answers', async ({ page, request }) => {
  await page.goto('/')
  // The shell (dev identity set) or the sign-in screen (no .dev.vars, as in CI).
  await expect(
    page.getByRole('heading', { level: 1, name: /Dashboard|Not signed in|Not authorised/ }),
  ).toBeVisible()
  const res = await request.get('/api/health')
  expect(await res.json()).toEqual({ ok: true })
})
