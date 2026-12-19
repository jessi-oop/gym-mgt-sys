# PRD: Gym Management System

Status: ✅ built · 🟡 partial · ❌ not built

Full behaviour, rules, API, security and theme: `docs/superpowers/specs/2026-12-19-gym-management-design.md`. This file is the summary.

## Goal
Replace the gym's paper attendance logbook with QR check-in, keep member and payment records, and remind members automatically before their membership expires. The owner checks attendance and income from home.

## Users and roles
- **Owner:** everything, plus staff/devices, plans and fees, activity log, import, expiry adjustments, permanent erase.
- **Staff:** all day-to-day actions; on the shared front-desk PC each write needs their PIN.
- **Device:** the front-desk tablet (later the IoT scanner); check-in only.
- Members never log in.

## Features
| Feature | Status | Notes |
|---|---|---|
| Project setup, deploy, login (Cloudflare Access), roles, devices, PINs, audit log | ❌ | Foundation for everything else |
| Members CRUD, photo, archive/erase, consent | ❌ | |
| Virtual ID card (browser-rendered PNG, reissue) | ❌ | QR holds a random token only |
| QR check-in on tablet + manual check-in | ❌ | Expired blocked; 3-hour duplicate rule |
| Payments, renewals, walk-ins, void | ❌ | Fixed prices; void latest only |
| Expiry reminders (SMS 3 days before and on the day) | ❌ | Daily 09:00 Manila, sent once |
| Owner reports (attendance, income, expiring) | ❌ | |
| CSV import of existing members, adjust expiry | ❌ | Import creates no payments |
| Weekly backup export to R2 | ❌ | |

## Non-functional
- Free hosting (Cloudflare free plan); SMS credits about ₱200–380/month if launched.
- ~300 members, 20–50 check-ins/day, 1 owner + a few staff.
- Dark red-and-black theme, WCAG AA contrast; works on PC, tablet, phone.
- Data Privacy Act: consent at sign-up, owner-only erasure.

## Out of scope
Member app or login, online payments, check-out times, Messenger integration, the IoT scanner itself, multiple branches.

## Success criteria
Criteria 1–17 (built and demo-ready) and 18 (launch, only if adopted) in the design doc's "Success criteria" section.
