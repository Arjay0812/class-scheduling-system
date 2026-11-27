# Class Scheduling System (CSS)

A web-based system that builds conflict-free class schedules from faculty availability, room inventory, and subject loads. Group project for **SIA101 – Systems Integration and Architecture**.

## What works now

- Role-based sign-in (Admin/Registrar, Department Head, Faculty)
- Faculty availability with ranked preferred days
- Room and lab management
- Automatic schedule generation with no double-booking of teachers, rooms, or sections
- Conflict detection with plain-language messages
- Manual override: move or lock a class
- Schedule view per role, and CSV export
- REST API (JSON) between the browser UI and the server

Planned (see Deliverables 3 and 4): notifications, PDF/Excel export, Google Calendar sync, QR check-in, what-if simulation, adaptive rescheduling, dashboard.

## Run it

Needs [Node.js](https://nodejs.org) 18 or newer. No packages to install.

```bash
git clone https://github.com/<your-org>/class-scheduling-system.git
cd class-scheduling-system
npm start        # or: node server.js
```

Open http://localhost:3000

| Role | Email | Password |
|---|---|---|
| Admin/Registrar | admin@css.edu | admin123 |
| Department Head | head@css.edu | head123 |
| Faculty | reyes@css.edu | faculty123 |

These are demo accounts with sample data. Data is held in memory and resets when the server restarts.

## Project layout

```
server.js                    REST API, scheduling rules, and static file server
public/
  index.html                 Browser UI markup (calls the API with fetch)
  css/style.css              Styles for the UI
  js/app.js                  UI logic and API calls
prototypes/
  dashboard.html             Dashboard prototype markup (Deliverable 10)
  css/dashboard.css          Dashboard styles
  js/dashboard.js            Dashboard data layer and Chart.js adapters
docs/                        Architecture and design documents
CONTRIBUTING.md              Branching, commit, and review rules
```

The dashboard prototype is served at http://localhost:3000/prototypes/dashboard.html

## Team

Arron Jay Unabia, Charl John Babor, John Lennard Apostol, Jopel Balbuena

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first commit.
