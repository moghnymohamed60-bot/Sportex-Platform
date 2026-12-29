# Sportex: the build specification

The product owner's specification, as given. The numbers are used in the code and in the README.

## 1. Your role and the goal
Act as a senior software architect and full-stack developer. Build Sportex, a sports club and academy management app, as a working product. Base it on the Figma mobile prototype described below. Every screen, button, form, tab, back button and workflow in the prototype must work against a real backend and a real database. Do not build a clickable mock with hard-coded screens.
The visual design is fixed. Keep the layout, spacing, colours, type, icons, copy and the order of sections from Figma. Change the look only where this prompt names a known design bug (section 12).
Sportex is sold to many Egyptian clubs and academies, not built for one club. Design the backend as multi-tenant from day one: every club-owned row has a club_id.
## 2. Source of truth: the Figma file
File: "SCMS-APP (Copy)", fileKey bO0ofwlSKtRWrc58ScV5Kj, page "SCMS Login" (node 0:1).
859 mobile frames, each 402 × 874 (iPhone-size).
Read it with the Figma MCP server: get_metadata for the frame tree, get_design_context and get_screenshot per frame before you build that screen, and get_variable_defs for tokens. Treat the generated code as a reference, then rebuild it as clean components.
The staff desktop console (Club Admin and Doctor) is a separate Figma file (GyFUZa36DBlcj0dSyuaWJn). This prompt covers the mobile app (Member and Coach). Build the Admin and Doctor APIs now, plus the minimal web screens listed in section 8, so that every mobile workflow can be completed end to end.
Most frames are states, not screens
The 859 frames show the same screen with different data. Build each group once, as a data-driven screen:
Figma frames
What they really are
Build as
Book - {court} Pick 1…31, Checkout 1…31, Confirmed 1h…5h (×4 courts, ~270 frames)
One booking flow with a chosen date, slot and duration
/book/[courtId] → times → checkout → confirmed
Register - {sport} {age group} Confirm (~200 frames, 22 sports)
One confirm screen per sport and age group
/register/[sportId]/[teamId]
Invite 6 … Invite 19 - … (14 age variants × 11 steps, plus divider frames)
One visitor-invite flow; the number is the visitor's age
/visitors/*, age is a form field. Drop the "Divider · Admin / Gate" frames: they are storyboard separators
Renew - Select/Checkout/Done 1…16
Membership plans
/membership/renew with the plan as a parameter
Family - State / Add / Add Found / Remove {name} 1…8
Family list states
/family with real family members
Coach - Player {name}, Report injury {name}, Injury sent {name} (20 players)
One player page
/coach/players/[playerId]
Schedule - SAT … FRI
One schedule with a day selector
/schedule?day=
Trips - {city} Details/Book/Confirmed (6 cities)
One trip flow
/trips/[tripId]
01 Splash, 02 Diamonds Meet, 03 Burst, 04 Reveal
One animated splash
Splash screen with a short animation, then auth check
## 3. Tech stack
Use one shared TypeScript codebase in a monorepo.
Layer
Choice
Why
Mobile app
React Native with Expo (TypeScript), Expo Router for file-based navigation
One codebase for Android and iOS
State and data
TanStack Query for server state, Zustand for small local state, React Hook Form + Zod for forms
Caching, retries and form validation
Backend
Node.js with NestJS (TypeScript), REST API, OpenAPI docs
Modular structure that maps to the system's processes
Database
MySQL 8 with Prisma ORM and Prisma migrations
The team's chosen database
Auth
JWT access token (15 min) + rotating refresh token, Argon2 password hashing, email OTP
Signup verification and password reset are in the design
Files
S3-compatible storage in an AWS Europe region (or a data centre in Egypt), signed upload URLs
Membership documents and medical files
Payments
Paymob (Egyptian cards and mobile wallets) behind a PaymentProvider interface, plus a MockPaymentProvider for demos
Bookings, renewals, trips
Push
Expo Notifications + an in-app notifications table
Notification centre and alerts
Email
Any SMTP provider behind an EmailService interface
OTP, reset link, invite status
QR
Signed, expiring tokens rendered with a QR library
Visitor passes and gate scan
Web console (minimal)
Next.js (TypeScript) in the same monorepo, sharing the API client and Zod schemas
Admin and Doctor actions
Dev and deploy
Docker Compose (MySQL, API, MinIO for files, Mailpit for email), GitHub Actions CI
One-command local setup
Before you use any library API, check its current documentation (Context7 or the official docs) and pin the current stable versions in package.json.
Repository layout:
apps/mobile Expo app (Member + Coach) apps/api NestJS API apps/console Next.js minimal Admin + Doctor console packages/ui design tokens + shared components packages/shared Zod schemas, types, API client
## 4. Design system: copy it exactly
Tokens (also check get_variable_defs in Figma):
Token
Hex
Use
navy
#10182D
Headings, dark cards, tab bar, text
blue
#176BFF
Primary buttons, links, active states
ink
#1257D6
Pressed or darker blue
lime
#B7F34A
Accent: active tab, progress, highlights. Text on lime is always navy
bg
#F4F7F8
Page background
steel
#56647A
Secondary text
tint
#E7F0FF
Blue tint backgrounds
limeTint / limeDark
#EAF9CC / #3F5F00
Success chips
red / redTint
#B42318 / #FDECEA
Errors, cancel, medical hold
border
#DDE4EA
Card borders
Font: Cairo (load it with expo-font). It also covers Arabic, so keep every string in an i18n file (English now, Arabic later, RTL-ready layouts with logical start/end padding).
Cards: radius 16, 1 px border, soft shadow, as in Figma.
Rebuild the Figma components as shared React Native components: Back Button, Success screen (title, subtitle, card, primary button, secondary as button/link/none, exactly like component set 6059:230), tab bars, cards, chips, list rows, inputs, bottom sheets and confirm dialogs.
Logo: the Sportex "Track Loop" logo. Slogan "Your club. One loop."
After you build each screen, compare it with get_screenshot of the matching frame and fix any difference in spacing, size or colour.
## 5. Roles and access
Role
Where
Notes
Member
Mobile
Main or Affiliate member. Can have family members (children, spouse) under their account
Player
Mobile (same login as the member)
A member registered in a team. Sees their dashboard, schedule, standings, recovery plan
Coach
Mobile
Logs in with a staff email. The role is detected from the account, not chosen by the user
Doctor
Web console
Receives injury reports, writes recovery plans, issues medical clearance
Club Admin
Web console
Approves registrations and visitor invites, posts news, manages courts, trips, plans
Gate staff
Web console (or the admin)
Scans visitor QR passes
Rules:
Use role-based guards on every API route, and check club_id on every query.
The coach sees only Cleared / Medical hold for a player. The diagnosis and medical records are visible only to the doctor, the player and the parent of a player under 18.
The coach owns player analytics, match results and standings. The member dashboard only shows them.
There is no Financial Staff role and no "Management" user. Don't add them.
## 6. Screens and routes
Wire every button and link to the route its Figma prototype link points to. Every back button uses router back. Modal pop-ups (delete account, cancel booking, remove family member) are dialogs over the current page.
Auth and onboarding
Splash (animated) → token check → Home, Coach Home, or Login.
05 Login: email + password, "Forgot password", "Sign up", and the link "Club staff? Log in with your staff email".
Staff login (05c Login - Coach): the same form. After login, the API returns the role and the app opens the Coach area.
Sign up: Signup 1/2 - Verify (membership number + email, then a 6-digit OTP; 2b - Not Matched when the membership number and email don't match the club record), Signup 3/4 - Details (name, phone, password), Signup 5 - Success.
Member - Reset password → Reset requested (email with a one-time reset link or code).
Errors: Error - Login failed, Error - Sign up email already registered.
Member area: tab bar Home, Services, Payments, Profile
Home (10 Home - News): news/announcements carousel first, then today's schedule, then today's training card with drill chips. Tapping a news item opens Member - Announcement details.
Notifications (Page - Notifications): list, mark as read, deep link to the related screen.
Services (Page - Services): tiles to Book a court, Join a sport, Membership, Family, Invite a visitor, Trips, Schedule, Dashboard, Team standing, My Recovery.
Payments (Page - Payments): payment history and upcoming dues from real payment records.
Profile (Page - Profile): Settings, Privacy Policy, About Us, Log out, Delete account (Profile - Delete Confirmation, soft delete + anonymise after a grace period).
Schedule (Page - Schedule, Schedule - SAT…FRI): the week's sessions and matches for the member's teams.
Dashboard (Page - Dashboard): the player's attendance %, rating, sessions, last matches, coach feedback, "Up next".
Team Standing & Results: league table, results, scorers for the player's team.
My Recovery (Page - My Recovery, (Confirmed)): the doctor's recovery plan: status, roadmap, diagnosis in simple words, treatment checklist, you can / please avoid, next check-up, questions to the doctor, and the "I've read and understood" confirmation.
Booking
Book - All Courts (filter Padel / Football) → court times (date strip + free slots) → pick slot and duration → Checkout (payment) → Confirmed. Plus Member - Booking details → Cancel booking → Booking cancelled (refund per policy). Errors: Error - Card details invalid, Error - Payment failed.
Join a sport
Register - All Sports → {Sport} Teams (age groups) → confirm → Request Sent → Member - Registration status (Pending / Approved / Rejected). Errors: Error - Already registered in team, Error - Team is full. The registering person can be the member or one of their family members.
Membership and family
Membership - Overview.
Renew: Renew - Select (plan) → Checkout → Done.
Switch from Affiliate to Main member (Membership Switch - Form → Submitted): allowed only when the member is over 21. The form uploads 8 documents, including the birth certificate and the bachelor's degree. An admin reviews it.
Family: Family - Manage, Add (search by membership number or national ID) → Add Found → confirm, Remove {name} (dialog), Member - Family record.
Visitor pass
Invite - Form (visitor name, age, phone, date) → Pending → (admin reviews in the console) → notification → Confirmed with QR Pass → Gate Scan result → Visit Completed. Also Rejected and Invite - Cancelled (the member cancels before the visit). One active QR per invite, valid only on the visit date.
Trips
Trips - All Trips → {City} Details → Book (number of people) → Confirmed.
Coach area: tab bar Home, Plan, Players, Results
Coach - Home: next session, "Take attendance", quick actions, this week, "needs attention", Log out.
Plan: Coach - Training plan (week view) → Add session → Session added. A new session appears in the players' Schedule.
Coach - Attendance → Attendance saved. It updates every player's attendance %.
Coach - My players (roster with Cleared / Medical hold) → Coach - Player {name} (stats, last 5 matches, rate today's session, comment, record analytics) → Analytics saved. The comment appears in the player's "Coach feedback".
Injury report: Report injury {name} (body area, what happened, severity, date) → Injury sent. It creates a case in the doctor's inbox and sets the player to Medical hold. A player already on Medical hold has no "Report injury" button (as with Zeina Mahmoud).
Coach - Match results → Record result (score, scorers) → Result saved. It updates the league standings and the members' Team Standing screen.
## 7. Database (MySQL 8, via Prisma)
Use snake_case tables, BIGINT or UUID primary keys, created_at / updated_at on every table, soft delete where users can delete, and foreign keys with indexes. Minimum tables:
Tenancy and users: clubs, users (email, password_hash, role, status), members (membership_no, type Main/Affiliate, birth_date, user_id nullable for family members without a login), family_links (owner_member_id, member_id, relation), staff (user_id, role Coach/Doctor/Admin/Gate, staff_id), refresh_tokens, otp_codes, password_resets.
Membership: membership_plans, memberships (member, plan, start, end, status), membership_switch_requests (status, reviewer), documents (owner, type, file_key, status).
Sports and teams: sports, teams (sport, age group, gender, capacity, coach_id, season), team_registrations (member, team, status), team_players.
Training and matches: sessions (team, type training/match, start, end, location, drills JSON), attendance (session, player, status), matches (team, opponent, date, home/away, score_for, score_against, competition), match_scorers, standings (computed table or view per competition).
Analytics: player_ratings (session, player, rating), player_stats (player, match, points or goals, etc.), coach_comments.
Medical: injury_reports (player, coach, details, severity, status), medical_cases, recovery_plans (sections JSON, sent_at), recovery_acknowledgements, clearances (player, status Cleared/Medical hold, by doctor). Restrict medical tables at the API level and log every read in audit_logs.
Facilities: courts (sport, name, photo, price per hour), court_slots or opening hours, bookings (court, member, start, end, status, price), with a unique constraint that blocks double booking of the same court and time.
Visitors: visitor_invites (member, visitor name, age, phone, visit date, status Pending/Approved/Rejected/Cancelled/Completed), visitor_passes (invite, qr_token_hash, expires_at, scanned_at, scanned_by).
Trips: trips, trip_bookings.
Money: payments (member, purpose booking/renewal/trip, amount EGP, provider, provider_ref, status), refunds.
Communication: announcements, notifications (user, type, title, body, deep_link, read_at), push_tokens.
System: audit_logs, settings.
Write a seed script with the demo data shown in Figma: the coach Ahmed Samir ([ahmed.samir@coach.gezira.club](mailto:ahmed.samir@coach.gezira.club)), the doctor and admin accounts, the 20-player team roster (Haya Tanany #10, 94% attendance, Zeina Mahmoud on Medical hold, and the others), the week of 5–11 Dec sessions, the Ahly U16 match on Friday, courts (Padel Court 1 and 2, Football 5v5 and 7v7), the 6 trips, the plans, and a family (Mona Adel, Salma Ahmed, Youssef Ahmed). Use realistic Egyptian names and EGP prices.
## 8. API and the minimal console
REST under /api/v1, grouped by module: auth, members, family, memberships, sports, teams, registrations, sessions, attendance, matches, analytics, medical, courts, bookings, visitors, trips, payments, announcements, notifications, files, admin.
Validate every request with Zod schemas shared from packages/shared. Return consistent errors { code, message, fields? } and map each Figma error screen to a code (AUTH_INVALID, EMAIL_TAKEN, ALREADY_IN_TEAM, TEAM_FULL, CARD_INVALID, PAYMENT_FAILED, SLOT_TAKEN, NOT_ELIGIBLE_AGE).
Paginate lists. Use idempotency keys on payment and booking creation.
Payment webhooks confirm a booking, renewal or trip only after the provider says the payment succeeded.
Minimal web console (apps/console), enough to complete the mobile flows:
Admin: approve or reject team registrations, visitor invites and membership switch requests; post announcements; manage courts, plans and trips; scan or enter a visitor QR code.
Doctor: injury inbox, write and send a recovery plan, set Cleared / Medical hold.
Use the same brand tokens. When the team shares the desktop Figma file, restyle these screens to match it.
## 9. Workflows that must work end to end
A new member signs up with their membership number, verifies the OTP, logs in, and sees Home.
A member books Padel Court 1 for a date and slot, pays, sees the booking in Payments and Booking details, and can cancel it. A second member can't book the same slot.
A member registers their child in Football U12. The admin approves it. The member gets a notification and the status changes. A full team shows "Team is full".
A member invites a visitor. The admin approves it. The member gets a QR pass. The gate scans it once. A second scan, a scan on another day, or a scan after cancelling fails.
A member over 21 uploads the 8 documents to switch to Main member. The admin approves it and the membership type changes. A member under 21 can't open the form.
A member renews their membership with a plan and payment. The end date moves forward.
A coach logs in with a staff email, adds a session (it appears in the players' Schedule), takes attendance (percentages update), rates players and comments (shown in the player's Dashboard), records a match result (standings update).
A coach reports an injury. The doctor sees it, sends a recovery plan, and the player reads it in My Recovery and confirms. The coach sees only Medical hold, then Cleared when the doctor clears the player.
A member books a trip and sees it confirmed.
Each of these actions creates the matching notification.
## 10. Security, privacy and quality
Egypt's Personal Data Protection Law 151/2020: collect only what each screen needs, get guardian consent for players under 18, keep medical data separate and logged, support data export and account deletion.
Rate-limit login, OTP and reset. Lock an account after repeated failures. Store tokens in Expo SecureStore. Use HTTPS only.
Signed upload URLs that limit file type and size. Scan uploads before admins can open them.
Accessibility: text contrast of at least 4.5:1, touch targets of at least 44 px, screen-reader labels on icon buttons.
Every screen has loading, empty and error states that use the existing Figma styles. Show offline errors with a retry button.
## 11. How to work
Work in phases. Finish and test each phase before the next one, and commit after each.
Monorepo, Docker Compose, MySQL, Prisma schema, migrations, seed data, CI.
Design tokens and shared components in packages/ui, checked against Figma screenshots.
Auth: signup with OTP, login, staff login with role detection, reset password, refresh tokens.
Member core: Home, Notifications, Services, Profile, Settings, Schedule, Dashboard, Standings.
Booking and payments (mock provider first, then Paymob sandbox).
Join a sport, Membership (renew, switch), Family.
Visitor passes with QR and gate scan; Trips.
Coach area: plan, attendance, players, analytics, injury report, match results.
Medical flow with the console: doctor inbox, recovery plan, clearance; admin approvals.
Hardening: security, privacy, accessibility, performance, error states.
Testing:
Unit tests for business rules (age 21 rule, double booking, team capacity, QR validity, standings calculation, coach can't read diagnosis).
API integration tests against a test MySQL database.
End-to-end tests for the 10 workflows in section 9 (Maestro or Detox on mobile, Playwright on the console).
Definition of done:
Every Figma screen in section 6 exists, matches its frame visually, and every interactive element does something real.
No hard-coded data in screens. Everything comes from the API.
docker compose up starts the full system with seed data, and a README explains setup, demo accounts and how to run the tests.
## 12. Design issues to fix while building
Membership Switch - Submitted shows "7 of 7 attached". It must read 8 of 8 (the bachelor's degree was added), and the large lime square needs its icon.
Page - Notifications has no status bar area. Use the same safe-area header as the other pages.
The member Schedule calls Friday a "Friendly game", but Standings and the coach screens show a league match vs Ahly U16. Use one source: the matches table.
Drop the storyboard-only frames: the "Divider · Admin / Gate" frames and the duplicate "Notification" step inside the visitor flow (it is the normal Notifications page).
