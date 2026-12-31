# Sportex web platform

Sports club and academy management for Egyptian clubs. **Your club. One loop.**

The website serves members, coaches, doctors, club admins and the gate. [The plan](docs/IMPLEMENTATION_PLAN.md) lists what it does and the decisions behind it.

## Run it

You need [XAMPP](https://www.apachefriends.org) or PostgreSQL, Node 22.18 or newer, and pnpm. No Docker.

1. In the XAMPP Control Panel, press Start next to MySQL.
2. In this folder, run:

```sh
pnpm install
pnpm run setup
pnpm dev
```

Open http://localhost:3100. `setup` writes `.env`, creates the database `sportex_web` and adds the demo club. It does not touch other databases, and running it again changes nothing.

### PostgreSQL instead of XAMPP

In `.env`, set `DATABASE_URL` to your server, then run `pnpm run setup` again:

```sh
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/sportex_web"
```

The website uses one database at a time, the one in `DATABASE_URL`. The two do not copy data to each other.

XAMPP's "MySQL" is MariaDB 10.4, an old version that is fine for development. Run a real club on MySQL 8 or PostgreSQL.

## Demo accounts

The password of every account is `Sportex#2026`.

| Role                     | Email                            |
| ------------------------ | -------------------------------- |
| Player                   | `haya.tanany@example.com`        |
| Player on medical hold   | `zeina.mahmoud@example.com`      |
| Main member              | `ahmed.tanany@example.com`       |
| Affiliate member over 21 | `omar.khalil@example.com`        |
| Coach                    | `ahmed.samir@coach.gezira.club`  |
| Doctor                   | `nour.hassan@doctor.gezira.club` |
| Club admin               | `admin@gezira.club`              |
| Gate                     | `gate@gezira.club`               |

To try the sign-up, use membership number `204540`, born 2 October 1998, with `nadine.mostafa@example.com`. The emailed code is saved in `.local/mail`.

The demo club has data for 5 to 11 December 2026. `DEMO_NOW` in `.env` moves the club's calendar to that week. The calendar starts again at that time whenever the site restarts, so something you did just before a restart can look like it is still to come for a while.

## Run the built site

```sh
pnpm build
pnpm start
```

With the demo settings, `pnpm start` stops and says what to change. To run the demo anyway, set `ALLOW_DEMO="true"` in `.env`.

## Test it

```sh
pnpm test
```

The database tests create and drop their own database, `sportex_web_test`. To run them on PostgreSQL too, set `TEST_POSTGRES_URL` in `.env`.

The browser tests go through the whole site as each kind of user, and check every photo on phone, tablet and desktop. They change the demo club, so give them a database of their own and make it again before each run. In Git Bash:

```sh
export DATABASE_URL="mysql://root@127.0.0.1:3306/sportex_web_e2e"
pnpm run setup
pnpm build
pnpm test:e2e
```

To start again, drop `sportex_web_e2e` in phpMyAdmin. On Windows the tests use the installed Edge. Elsewhere, run `pnpm exec playwright install chromium` once.

## Change the database

Edit `prisma/schema.prisma`, then:

```sh
pnpm db:generate
pnpm db:diff name_of_change
pnpm db:migrate
```

`db:diff` writes a migration for each engine, so both test databases must be set in `.env`.

## Before a real club uses it

`.env.example` explains every setting. A real site needs:

- MySQL 8 or PostgreSQL, HTTPS, and `APP_URL` with the `https://` address
- a long random `APP_SECRET`, and no `DEMO_NOW` or `ALLOW_DEMO`
- `SMTP_URL` for email, S3-compatible storage for documents, and `CLAMAV_URL` to scan uploads
- `PAYMENT_PROVIDER="paymob"` with the five Paymob keys
- `TRUST_PROXY` set to the number of proxies in front of the site. Without it, everyone behind the proxy shares one login limit

## Photos

Every photo is real and stored in this project. [IMAGE_CREDITS.md](IMAGE_CREDITS.md) and the `/credits` page name the photographers.
