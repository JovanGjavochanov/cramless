# Cramless

A study planner for the exam session. It turns your courses, deadlines and free time into a day-by-day study plan.
Internet Programming project, UACS 2026. See [PROPOSAL.md](PROPOSAL.md) for the plan and [DEVLOG.md](DEVLOG.md) for how it's being built.

**Live app:** https://cramless-uacs.vercel.app

## What it does

- **Courses**: start from the UACS Computer Science 5th-semester preset or add your own. Each course has topics with estimated hours, an exam date, grading components, projects with deadlines, and a self-assessment (how well you know it, how hard it is).
- **Availability**: your free time each week, one-off busy days, an optional limit on hours a day for all courses together, and the university calendar (holidays, breaks, the exam period) from the preset. Nothing is planned on public holidays.
- **Plan**: a day-by-day schedule built from all of that, earliest deadline first, in 30- or 60-minute sessions, never more than your chosen hours a day per course. Courses you rated hard and know less well start first, topics you're already learning need half the time, and the last 2 study days before each exam get a review session. See it a week at a time on `/week`, or per course on its page.
- **Re-planning**: mark a session done or missed. Missed work is planned again in your free time, without moving the sessions you already have. Pin a session to keep it at its time.
- **Readiness**: each course is on track, needs attention, or at risk, with the reason in words.
- **Today** (`/`): today's sessions, a countdown to the next exam, and the courses at risk.
- **Grades** (`/grades`): every course's grade from the scores entered on its page (UACS scale, final percent rounded), the term GPA both as my.uacs shows it and weighted by credits, and the lowest letter needed in every unfinished course for a target GPA. Each course page also says what average you need on the rest for the letter you want.
- **Focus timer** (`/focus`): 25-minute rounds with 5-minute breaks and a long break after 4 rounds, or 50/10. The **relax zone** (`/relax`) only opens while a break is running, and closes when it ends. It has Minesweeper, playable with the keyboard (arrow keys, Enter, F to flag).

- **Settings**: download a backup file of everything, restore from one, or delete all your data.

Everything is saved in your browser (localStorage). There is no account and no server, so the backup file is how you keep your data safe or move it to another device.

## How it's built

Angular 22 (standalone components, signals, zoneless), TypeScript in strict mode, Vitest for tests.

- `src/app/<feature>/`: one folder per feature (`courses`, `projects`, `availability`, `plan`, `today`, `onboarding`, `settings`), each with its store, pages and components.
- `src/app/planner/`: the planning algorithm and the readiness model, as pure TypeScript functions with no Angular, tested on their own.
- `src/app/core/`: the domain types and the one storage service everything is saved through.
- `src/app/data/`: runtime validation of anything read from storage or files, because TypeScript types don't exist at runtime.
- State lives in services: a private signal, a read-only view, and methods that update it immutably.

The tests cover the planner, the readiness model, the stores, the validators and the pages, and run [axe-core](https://github.com/dequelabs/axe-core) on every page against the WCAG 2.x A and AA rules.

## Running locally

Requires Node.js 24 and npm.

```bash
npm install
npm start                   # dev server at http://localhost:4200
npm test -- --watch=false   # unit tests (Vitest), single run
npm run build               # production build in dist/cramless/browser
```

## Deployment

Vercel builds and deploys every push to `main`, using the settings in [vercel.json](vercel.json) (`npm run build`, publishing `dist/cramless/browser`).
The rewrite to `/index.html` in that file makes deep links and page refreshes work with the Angular router instead of returning a 404. Real files (JS, CSS, the favicon) are served before the rewrite applies.

The project was first hosted on Netlify (https://cramless-uacs.netlify.app). That copy is frozen at an early version and is no longer updated; see the DEVLOG entries from 2026-11-23 and 2026-11-24 for why it moved.

## AI usage

To be completed as the project goes. So far:
- **Claude Code** (agent): read the course materials with me, helped brainstorm and scope the project idea, ran `ng new`, wrote the first drafts of the proposal and DEVLOG entries (which I reviewed and edited), set up hosting (Netlify, then Vercel), and replaced the scaffold welcome page with an empty app shell. Project rules for the agent are in [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md).
