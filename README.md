# FLEX GYM

A member app for a gym: dashboard, guided workout player with timer and rep counter, class timetable with booking and cancellation, trainer sessions, meal and water log with targets worked out from your profile, body measurements with goals and CSV export, one-rep max calculator with personal records, community posts and challenges, and membership plans. The dashboard has a 3D bar loader (three.js) that shows which plates to put on each side.

Plain HTML, CSS and JavaScript, no build step. Serve the folder, for example `python -m http.server 8000`, and open `index.html`. The 3D view needs a server, not `file://`; a 2D plate diagram is shown either way.

| File | Purpose |
| --- | --- |
| `app.js` | Storage, sample data, header, menu, dialogs |
| `pages.js` | Logic for each page |
| `barbell3d.js` | The 3D barbell |
| `styles.css` | All styling |

It is a demonstration. Trainers, prices, class times and contact details are sample content, no payment is taken, and everything you enter stays in your browser.

## Screenshots

![Dashboard](docs/dashboard.jpg)

## Author

Shahzeb Faisal. LinkedIn: [shahzeb-faisal](https://www.linkedin.com/in/shahzeb-faisal-8b9190321/)

## License

MIT
