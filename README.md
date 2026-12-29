# Sportex web platform

Sports club and academy management for Egyptian clubs. **Your club. One loop.**

The website serves members, coaches, doctors and club admins. It is being built in phases; [the plan](docs/IMPLEMENTATION_PLAN.md) shows what is done.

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

The password is `Sportex#2026`. Login arrives in phase 4.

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

The demo club has data for 5 to 11 December 2026. `DEMO_NOW` in `.env` moves the club's calendar to that week. `pnpm start` refuses it unless `ALLOW_DEMO=true` is set too.

## Test it

```sh
pnpm test
```

The database tests create and drop their own database, `sportex_web_test`. To run them on PostgreSQL too, set `TEST_POSTGRES_URL` in `.env`.

## Change the database

Edit `prisma/schema.prisma`, then:

```sh
pnpm db:generate
pnpm db:diff name_of_change
pnpm db:migrate
```

`db:diff` writes a migration for each engine, so both test databases must be set in `.env`.
