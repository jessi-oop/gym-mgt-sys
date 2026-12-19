# Backlog

Status: 🔒 blocked · 🟢 ready · 🔨 in progress · ✅ done

Build order; each is one `/plan` feature. Success criteria numbers refer to the design doc.

## Now
- 🔨 **foundation** (task 1 of 15 done): scaffold (Hono + React + Vite + Drizzle + D1 + R2), validation commands and baseline, theme tokens, Cloudflare Access login (verify workers.dev support first), owner/staff roles, staging + production environments, CI, staff PINs, devices, audit log, deploy to Cloudflare. Criteria 13, 14, 15 (partly).

## Next
- 🔒 **members-and-card**: member CRUD, photo upload, consent, archive/erase, plans and settings, ID card PNG, reissue. Criteria 6, 16. Needs foundation Must include the full front-desk PIN E2E (front-desk login adds a member → PIN dialog, wrong/right PIN, activity log shows "<person> via Front desk"), moved here from foundation.
- 🔒 **check-in**: tablet scanning page, `POST checkins`, manual check-in, attendance list. Criteria 1–5. Needs members-and-card.
- 🔒 **payments**: new member payment, renew, walk-in, void, payment list. Criteria 7–9. Needs members-and-card.
- 🔒 **reminders**: daily cron, SMS provider + log provider, sent-once rule, reminder list, failure banner, 6-month auto-erase of archived members. Criteria 11, 12. Needs payments.
- 🔒 **reports-import-backup**: owner dashboard numbers, date-range summary, CSV import, adjust expiry, weekly R2 export. Criteria 10, 15, 17 (backup part).

## Later
- Launch checklist, only if the gym adopts it (criterion 18): register the SMS sender name (2 days–4 weeks), import the real spreadsheet, tell members how to get their virtual ID.
- Buy a domain if adopted, then add email reminders (Resend).
- Messenger utility messages as a free extra channel.
- IoT QR scanner using the device login.
