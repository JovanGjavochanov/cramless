# Cramless

[![Checks](https://github.com/JovanGjavochanov/cramless/actions/workflows/checks.yml/badge.svg)](https://github.com/JovanGjavochanov/cramless/actions/workflows/checks.yml)

A study planner for the exam session. It turns your courses, deadlines and free time into a day-by-day study plan.
Internet Programming project, UACS 2026. See [PROPOSAL.md](PROPOSAL.md) for the plan and [DEVLOG.md](DEVLOG.md) for how it's being built.

**Live app:** https://cramless-uacs.vercel.app

## What it does

- **Courses**: start from the UACS Computer Science 5th-semester preset or add your own. Each course has topics with estimated hours, an exam date, grading components, projects with deadlines, and a self-assessment (how well you know it, how hard it is). You can delete a course, topic or project from its edit page; it asks first.
- **Availability**: your free time each week, one-off busy days, an optional limit on hours a day for all courses together, and the university calendar (holidays, breaks, the exam period) from the preset. Nothing is planned on public holidays.
- **Plan**: a day-by-day schedule built from all of that, earliest deadline first, in 30- or 60-minute sessions, never more than your chosen hours a day per course. Courses you rated hard and know less well start first, topics you're already learning need half the time, and the last 2 study days before each exam get a review session. See it a week at a time on `/week`, or per course on its page.
- **Re-planning**: mark a session done or missed, and undo it if that was a mistake. Missed work is planned again in your free time, without moving the sessions you already have. Those only change when they're no longer possible, for example after you add a busy day or an exam moves. Pin a session to keep it at its time.
- **Moving a session**: drag it to another day on the week page, or use its Move button (by keyboard, or to a day in another week). It gets the first free time there and stays pinned. If the day is full, as few sessions as possible make room and their work is planned again; everything else stays. A move can be undone.
- **Calendar file**: download the sessions still to come and your exams as an `.ics` file from the Week page, for Google Calendar, Outlook or a phone.
- **Reading**: the Read button next to a topic searches the English Wikipedia for it. It searches as you type, and needs no account or key.
- **Readiness**: each course is on track, needs attention, or at risk, with the reason in words.
- **Today** (`/`): today's sessions and classes, a countdown to the next exam, the courses at risk, a chart of the hours done and planned per course, and every course's scores.
- **Timetable** (`/timetable`): your weekly classes, from the UACS preset or added by hand.
- **Grades** (`/grades`): every course's grade from the scores entered on its page (UACS scale, final percent rounded), the term GPA both as my.uacs shows it and weighted by credits, and the lowest letter needed in every unfinished course for a target GPA. The grading parts and their weights can be edited per course. Each course page also says what average you need on the rest for the letter you want.
- **Focus timer** (`/focus`): 25-minute rounds with 5-minute breaks and a long break after 4 rounds, 50/10, or your own times (remembered for next time). When the time is up it plays a short sound (you can turn it off) and, in another tab, changes the tab's title. The **relax zone** (`/relax`) only opens while a break is running, and closes when it ends; a game you've begun may be finished first. It has **Minesweeper**: beginner, intermediate, expert and custom boards, an optional no-guessing mode (every board can be finished by logic), chording, hints, replays, and records for time, 3BV/s, efficiency and win streaks. Playable with a mouse, a touch screen or the keyboard. It also links to seven short **daily puzzles** on other sites: Wordle, Connections, Krillion, Nerdle, Worldle, Bandle and the Lichess chess puzzle.
- **Look**: modelled on my.uacs.edu.mk, so it feels familiar to UACS students, with a light and a dark mode. It follows your device until you choose one. It's a student project, not an official UACS website.
- **Settings**: choose light or dark, download a backup file of everything, restore from one, or delete all your data.

Everything is saved in your browser (localStorage). There is no account and no server (only an article search is sent to Wikipedia), so the backup file is how you keep your data safe or move it to another device.

## How it's built

Angular 22 (standalone components, signals, zoneless), TypeScript in strict mode, the Angular CDK for drag and drop, Vitest for tests.

- `src/app/<feature>/`: one folder per feature (`courses`, `projects`, `timetable`, `availability`, `plan`, `today`, `grades`, `focus`, `articles`, `onboarding`, `settings`), each with its store, pages and components.
- `src/app/planner/`: the planning algorithm and the readiness model, as pure TypeScript functions with no Angular, tested on their own.
- `src/app/core/`: the domain types and the one storage service everything is saved through.
- `src/app/data/`: runtime validation of anything read from storage or files, because TypeScript types don't exist at runtime.
- State lives in services: a private signal, a read-only view, and methods that update it immutably.

The tests cover the planner, the readiness model, the stores, the validators and the pages, and run [axe-core](https://github.com/dequelabs/axe-core) on every page against the WCAG 2.x A and AA rules.

GitHub Actions runs the build and all the tests on every push ([checks.yml](.github/workflows/checks.yml)); the badge at the top shows the last result.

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

I used **Claude Code** (an AI coding agent) throughout the project. To be clear about what that means:

- **What it did:** helped read the course materials and scope the idea; ran `ng new`; wrote most of the code and the tests, one feature at a time, from my requests: the planner and its v2 rules, the stores, the pages, the timer, the grade calculator and Minesweeper. It wrote first drafts of the proposal and of DEVLOG entries, set up hosting (Netlify, then Vercel), ran `ng build` and `ng test` before calling a step done, and checked the pages in a browser. On the days I asked, it also made the commits.
- **What I did:** chose the project and what's in and out of scope; found and checked the UACS grading scale and the GPA rules against my own transcript; decided the rules (e.g. the plain-average GPA by default, rounding before the letter, breaks that start by themselves but rounds that wait for Start); reviewed the diffs, asked for changes, and edited the DEVLOG so it says what I think.
- **The rules it worked under** are in [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md): small steps, no new packages without asking, the planner as pure tested functions, every async state handled, AXE-clean and keyboard-usable pages, and no secrets or real grades in the repo.
- **What it didn't do:** nothing in the app calls an AI model at runtime, and no API keys are used anywhere.
