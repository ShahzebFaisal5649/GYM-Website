# FLEX GYM

A gym website and member app with a 3D gym floor, a bar loader, a front desk and a set-by-set training log.

![Home page](docs/home.jpg)

## What it does

**Visitors**: home page walk-through of the gym floor, class timetable with live places, coaches, membership plans, contact form, how many members are on the floor now.

**Members**
- Check-in pass: a QR code and an 8-character code for the front desk, week streak and a 12-week activity grid.
- Training log: saved and starter routines, set-by-set logging with a rest timer (1 to 4 minutes, add time or skip), past sessions that can be repeated, a CSV of every set, last session shown beside each exercise, suggested next weight, sets by muscle, weekly volume and one-rep max trend. Main lifts update personal records.
- Class booking with waitlist, trainer sessions, export of bookings to a calendar (.ics).
- Membership: pause for 7 to 30 days (60 a year), payment history and printable receipts.
- Bar loader in 3D with a warm-up planner (empty bar, 40, 60 and 80 percent, each with its plates), one-rep max records as plate stacks, guided workout player, food and water log, body measurements and goals, community posts and challenges, alerts, data export and account deletion.

**Staff**
- Front desk: check members in by pass code (a keyboard-style QR scanner works), see who is on the floor, busiest hours.
- Coach desk: rosters, attendance, cancelling a session, workout plans.
- Admin: members, roles, desk payments, renewals and reminders, class attendance report, payments CSV, temporary passwords, timetable, trainers, equipment, challenges, messages, announcements, gym details.

Memberships are paid at the front desk. No card details are taken and no email is sent.

![Training log](docs/training-log.jpg)

## Run it

```
npm install
npm start        # http://localhost:4110, data in .data/ (embedded Postgres)
npm test
```

## Deploy

Static files are served from `public/`, the API is the single function in `api/`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres. All tables are kept in the `gym` schema; new ones are added on the first request after a deploy. Without it the API answers 503. |
| `ADMIN_SETUP_CODE` | A long random code (8 characters minimum). The first person to enter it in Account settings becomes admin. It stops working once an admin exists. |

The first start adds a starting timetable (three classes, three coaches, equipment, challenges) which the admin can edit or remove. Set the gym's time zone, address and phone under Admin, Settings.

## Limits

- No online payment and no email. Password resets are done by an admin in person.
- Only the portfolio site may show this app in a frame, and the admin page cannot be framed at all (see `vercel.json`).
- The front desk takes the code from a scanner or typed by hand; it does not use a camera.
- The home page walk-through is pre-rendered images, so it needs no WebGL. The bar loader and record stacks do; without it the bar loader keeps its scale drawing and the records show a photo. Three.js and the fonts load from public CDNs.
- To re-render the home page images after changing the equipment models, see `scripts/render/render.mjs`.

## Documentation and credits

- [Documentation (PDF)](docs/FlexGym-Documentation.pdf)
- [Asset sources](public/assets/CREDITS.txt)

## Author

Shahzeb Faisal. LinkedIn: [shahzeb-faisal](https://www.linkedin.com/in/shahzeb-faisal-8b9190321/)

## License

MIT
