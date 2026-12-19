import { test } from '@playwright/test'

/** Seeded people (scripts/seed.sql). */
export const people = {
  owner: 'owner@example.com',
  maria: 'maria@example.com',
  frontDesk: 'frontdesk@example.com',
  unknown: 'nobody@example.com',
}

/** Sign the tests in this file or describe block in as `email` (server: local only). */
export function signInAs(email: string) {
  test.use({ extraHTTPHeaders: { 'X-Dev-Identity': email } })
}
