# Sportex web platform: implementation plan and task list

Status: **approved on 29 December 2026**. Phases 1 and 2 are done.

Sources: the web build brief, [the shared spec](sportex-implementation-prompt.md), the desktop Figma file (926 top-level nodes, about 209 distinct groups), and the finished `Sportex-Mobile-App` project.

## 1. Decisions made

- **Own backend.** The website has its own backend and database, with table names that follow the mobile app's schema. A booking made on the website does not appear in the mobile app until the two are joined.
- **XAMPP and PostgreSQL instead of Docker.** This replaces the brief's "MySQL 8 only" and "docker compose up". One schema produces a client and migrations for each engine, and `DATABASE_URL` picks one. XAMPP is the default. The site uses one database at a time.
- **XAMPP runs MariaDB 10.4**, not MySQL. It is fine for development. GitHub also tests on MySQL 8.4, which is what a real server should run, or PostgreSQL.
- **No MinIO or Mailpit.** In development, uploaded files and emails go to the `.local` folder. S3 storage and SMTP are settings for a real server.

- **The API follows the mobile project's.** The same services and tests, under `/api/v1`, with a cookie session in place of tokens.
- **Logins last** 30 days for members and 12 hours for staff, because staff often share a computer.
- **Muted notices still arrive.** They are stored as already read, so nothing is lost and no badge shows.

## 2. Architecture

One Next.js application. Pages and route handlers call services in `src/server/<module>`; only services touch the database.

```
src/app/(auth) (member) coach admin doctor gate credits api
src/components/ui         shared components
src/server/<module>       business logic
src/server/{db,auth,files,mail,payments}
src/lib/schemas           Zod, shared by client and server
src/i18n/en.json
prisma/                   schema, migrations, seed
data/image-manifest.json
scripts/fetch-images.ts
tests/{unit,integration,e2e}
```

| Package                          | Version                | Note                                                                          |
| -------------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| Next.js / React                  | 16.5.3 / 19.3.1        |                                                                               |
| TypeScript                       | 6.0.3                  | 7.1.2 exists. The mobile project already runs 6.0.3 with this Next.js version |
| Prisma                           | 7.10.1                 | Prisma 8 is out, but `@prisma/client` is still at 7.10.1                      |
| Tailwind / Zod / React Hook Form | 4.3.5 / 4.6.7 / 7.94.0 |                                                                               |
| TanStack Query / next-intl       | 5.109.0 / 4.17.5       |                                                                               |
| sharp / @node-rs/argon2          | 0.35.6 / 2.2.2         |                                                                               |
| Playwright / Vitest              | 1.66.1 / 5.1.2         |                                                                               |

Prisma 7 needs a driver package per engine: `@prisma/adapter-mariadb` for MySQL and MariaDB, and `@prisma/adapter-pg` for PostgreSQL.

**Sessions:** a random token in an httpOnly, secure, same-site cookie. Only its hash is stored, and it rotates.
**Double booking:** one row per booked hour, with a unique key on court and time.
**Money:** whole piastres. **Times:** UTC, shown in Cairo time.
**Demo date:** the seed describes 5 to 11 December 2026, which has passed. `DEMO_NOW` sets the club calendar to 6 December. Login, codes and expiry use the real clock.

### Tables

Start from the mobile schema (clubs, members, teams, sessions, matches, medical, bookings, visitors, trips, payments, notifications, audit log). Changes for the web:

- Add `facilities`, `maintenance_windows`
- Add `equipment_items`, `equipment_requests`, `purchase_orders`
- Add `seasons`, `training_plans`, `training_plan_sessions`
- Add `reports` for the club admin and doctor reports
- Add `image_id` to courts, facilities, sports, trips, announcements and equipment
- Replace `refresh_tokens` with `web_sessions`

## 3. Photos

63 slots. The mobile project's credit list has 38 Unsplash photos that fit. Each source page is opened again, checked against the photo rules, and downloaded at full size. The mobile files are only 1200 px wide, below the 1600 px the brief needs.

| Area                        | Needed | Candidates | To find |
| --------------------------- | ------ | ---------- | ------- |
| Login panel                 | 1      | 0          | 1       |
| Courts                      | 4      | 4          | 0       |
| Facilities                  | 5      | 0          | 5       |
| Sports                      | 22     | 22         | 0       |
| Trips: 6 covers, 12 gallery | 18     | 6          | 12      |
| News                        | 6      | 6          | 0       |
| Equipment                   | 6      | 0          | 6       |
| Medical desk header         | 1      | 0          | 1       |

Destinations, read from Figma: Alexandria, Ain Sokhna, Fayoum, Hurghada, Siwa, Luxor.

Some candidates may fail the stricter rules, especially those with children (swimming lesson, gymnastics, family sports day) or visible logos. Those are replaced.

## 4. Where the sources disagree

Work continues with these choices unless you change them.

| #   | Conflict                                                                                                            | Choice                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1   | The brief describes a sidebar. The frames opened so far show a top bar: white for members, navy with tabs for staff | Follow Figma. A menu overlay on small screens                                                 |
| 2   | Figma's staff login has role buttons. The brief says the role comes from the account                                | No role buttons                                                                               |
| 3   | Members see a booking confirmed after payment. The admin page has Approve and Decline for paid bookings             | Payment confirms. Approve marks it reviewed. Decline cancels, refunds and notifies the member |
| 4   | "Over 21" in the brief, "from age 21" in Figma                                                                      | From the 21st birthday                                                                        |
| 5   | Figma's membership page lets a 16-year-old open the switch form "to show the flow"                                  | Blocked under 21. The demo uses a member over 21                                              |
| 6   | The brief says the submitted page reads "7 of 7". Figma already reads "8 of 8"                                      | Keep 8 of 8, and check the icon                                                               |
| 7   | Friday's match is called a "friendly" in the schedule and in a notification                                         | Both read the `matches` table: league match, Ahly U16                                         |
| 8   | Steel text sits on the grey page background in Figma. The brief allows it only on white                             | A darker secondary colour on the page background                                              |
| 9   | Figma draws emoji for the bell, settings and sports                                                                 | Line icons for the bell and settings. Photos for sports, as the brief asks                    |
| 10  | Figma shows illustrations for trips and news                                                                        | Real photos in the same positions                                                             |
| 11  | Zeina's injury plan appears on Haya's recovery page                                                                 | The plan belongs to Zeina, who is on medical hold                                             |

Smaller decisions made while building:

- **Login and settings:** no Face ID or fingerprint login, no dark mode, English only. These are phone features in Figma.
- **Calendar and PDF:** "Add to calendar" gives an `.ics` file. "Download PDF" opens the browser's print window, where the page can be saved as a PDF.
- **Coach:** Figma's question "Is there a gym session?" is a session type. Ratings and comments belong to one match or session. The result form lists every player. Marking a player on medical hold as present needs a reason, and the doctor is told.
- **Doctor:** the recommendation is a standard plan chosen by fixed rules, which the doctor edits before sending. It is not AI. Blood type and allergies are not stored.
- **Season schedule:** the coach writes the weekly plan and marks it ready, or the admin places the training times on a week calendar (draw, move and stretch), which makes the plan ready too. The admin then publishes. Publishing is refused while two teams share a court. After that the admin changes or cancels one day, or every following week. The dates are fixed once published.
- **Bookings:** payment confirms a booking. The admin marks it as seen, or cancels it with a full refund.
- **Reports:** by month, quarter, calendar year or any other days, each beside the period before. A running period is compared with as many days. The sport filter narrows the sports and the attendance only. Both reports can be taken out as Excel and PDF.
- **Finance report:** revenue on the accrual basis (IFRS 15, Egyptian standard 48). Courts are earned when the game ends, trips when they end, memberships day by day; gym, academy and visitor fees when they are paid, because the days they cover are not stored. What is paid and not delivered shows as unearned revenue, with a roll-forward that always balances. The Excel file has working formulas and a ledger with membership numbers, no names. The site stores no costs and no VAT, so it is not a profit and loss statement. Court balances due at the club are shown beside the revenue, not in it. Every export is written to the audit log. The report belongs to the admin: there is no finance role.
- **Memberships:** approving a switch to Main needs three checks ticked.
- **Visitors:** a visit can be requested from tomorrow up to 14 days ahead.
- **Trips:** members see guests of others with a shortened name, such as "Omar K."

Other business rules follow the mobile project's `docs/decisions.md`, so the two products behave the same: a 10-minute hold on unpaid courts and trip seats, refunds up to 24 hours before a court booking and 48 hours before a trip, and lockout after five wrong passwords.

## 5. Task list

Each phase ends with type check, lint, tests, a browser comparison with Figma, and a commit.

### Phase 1: foundation

- [x] Next.js project, strict TypeScript, lint, Tailwind tokens
- [x] XAMPP and PostgreSQL setup in one command, `pnpm run setup`
- [x] Prisma schema, migrations, club-scoped database client
- [x] Seed: accounts, 20 players, the week's sessions, Ahly U16 match, courts, trips, plans, news, family
- [x] GitHub Actions (written; it first runs after a push)
- **Check:** `pnpm run setup` gives a seeded system on either engine. A query for another club returns nothing.

### Phase 2: photos

- [x] Manifest schema and `fetch-images.ts`
- [x] Check the 38 candidates, find the other 25
- [x] `IMAGE_CREDITS.md`, `/credits`, `MISSING_PHOTOS.md`
- **Check:** every slot is filled or listed. Every file is under 250 KB and the folder under 40 MB.

### Phase 3: components

- [x] Member top bar, staff header, menu overlay, page header
- [x] Buttons, inputs, dropdowns, stepper, cards, chips, tables, dialogs, Success screen
- [x] Loading, empty and error states
- **Check:** each component matches Figma at 1440 px and works at 390 px, with a keyboard, and right to left.

### Phase 4: login

- [x] Splash and session check
- [x] Sign-up with emailed code, including not matched and email taken
- [x] Member and staff login, reset password, lockout, rate limits
- **Check:** workflow 1 passes. Each role reaches only its own area.

### Phase 5: member

- [x] Home, schedule, dashboard, standings, notifications, profile, settings
- [x] Booking, checkout, confirmed, cancel, payment errors
- [x] `MockPaymentProvider`
- [ ] Paymob sandbox: written, not tried, because the keys are missing
- [x] Join a sport and registration status
- [x] Membership, renewal, switch to Main with 8 documents, family
- **Check:** workflows 2, 3, 5 and 6 pass. Two members booking one slot at once gives one booking.

### Phase 6: visitors and trips

- [x] Invite, pending, rejected, cancelled, QR pass, share link, PDF
- [x] Admin review and gate scan
- [x] Trips, gallery, booking, confirmed, admin management
- **Check:** workflows 4 and 9 pass. A second scan, a wrong day and a cancelled pass are refused.

### Phase 7: coach

- [x] Home, training plan, attendance with override, equipment request
- [x] Players, analytics, squad dashboard, match results, standings
- [x] Injury notification
- **Check:** workflow 7 passes. A result changes the standings the member sees.

### Phase 8: doctor and admin

- [x] Medical desk, inbox, diagnosis, uploads and recommendation, reports, clearance
- [x] My Recovery with confirmation
- [x] Season week calendar, monthly, quarterly and annual reports, finance report with Excel and PDF
- [x] Admin overview, players and teams, sessions, season schedule, reports, equipment, facilities, news, memberships
- **Check:** workflow 8 passes. Tests show a coach cannot get a diagnosis from any route, and every medical read is logged.

### Phase 9: hardening

- [x] Image crawl of every route at 390, 768 and 1440 px
- [x] Accessibility, security headers, data export, account deletion
- [x] Lighthouse at least 85 on Home and Trips
- [x] README with setup, demo accounts and tests
- **Check:** the full definition of done in section 10 of the brief. Workflow 10: every action creates its notification.

## 6. Files and accounts needed from you

| Item                     | Needed for | Until then                                           |
| ------------------------ | ---------- | ---------------------------------------------------- |
| Brand kit zip            | Phase 3    | Export the logo from the Figma page "Assets / Brand" |
| `intro-photo-options.md` | Phase 2    | Search for the login photo                           |
| Paymob sandbox keys      | Phase 5    | Mock payments. Paymob stays untested                 |

`docs/sportex-implementation-prompt.md` was not in the folder. It is a copy of `Sportex-App/docs/SPEC.md`, whose sections 5, 7, 9 and 10 match what the brief refers to.
