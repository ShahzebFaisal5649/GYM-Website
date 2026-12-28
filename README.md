# FLEX GYM

A gym website and member app.

- Public: home page with a 3D gym floor, class timetable, coaches, membership plans, contact form.
- Members: dashboard, bar loader, class booking with waitlist, trainer sessions, guided workout player, one-rep max records, food and water log, body measurements and goals, community posts and challenges, alerts, data export.
- Trainers: class rosters, attendance, cancelling a session, workout plans for their members.
- Admin: members, roles, desk payments, temporary passwords, timetable, trainers, equipment, challenges, messages, announcements, gym details.

Memberships are paid at the front desk. No card details are taken and no email is sent.

![Dashboard](docs/dashboard.jpg)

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
| `DATABASE_URL` | Postgres. All tables are created in the `gym` schema on first request. Without it the API answers 503. |
| `ADMIN_SETUP_CODE` | A long random code (8 characters minimum). The first person to enter it in Account settings becomes admin. It stops working once an admin exists. |

The first start adds a starting timetable (three classes, three coaches, equipment, challenges) which the admin can edit or remove. Set the gym's time zone, address and phone under Admin, Settings.

## Author

Shahzeb Faisal. LinkedIn: [shahzeb-faisal](https://www.linkedin.com/in/shahzeb-faisal-8b9190321/)

## License

MIT
