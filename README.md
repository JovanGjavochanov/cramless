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
- **Today** (`/`): today's sessions and classes, a countdown to the next exam, the courses and projects at risk, a chart of the hours done and planned per course, and every course's scores.
- **Timetable** (`/timetable`): your weekly classes, from the UACS preset or added by hand.
- **Grades** (`/grades`): every course's grade from the scores entered on its page (UACS scale, final percent rounded), and the term GPA both as my.uacs shows it and weighted by credits. Enter a target GPA and it says which grade to aim for in each unfinished course, and which old courses are worth a makeup exam this semester. It suggests a few smaller raises before one big one. The grading parts and their weights can be edited per course. Each course page also says what average you need on the rest for the letter you want.
- **Focus timer** (`/focus`): 25-minute rounds with 5-minute breaks and a long break after 4 rounds, 50/10, or your own times (remembered for next time). When the time is up it plays a short sound (you can turn it off) and, in another tab, changes the tab's title.
- **Relax zone** (`/relax`): only opens while a break is running, and closes when it ends; a game you've begun may be finished first. It links to seven short daily puzzles on other sites: Wordle, Connections, Krillion, Nerdle, Worldle, Bandle and the Lichess chess puzzle.
- **Minesweeper** (in the relax zone): beginner, intermediate, expert and custom boards, an optional no-guessing mode (every board can be finished by logic), chording, hints, replays, and records for time, 3BV/s, efficiency and win streaks. Playable with a mouse, a touch screen or the keyboard.
- **Music** (on every page): search YouTube for a song or playlist by name and play it without leaving the site, or press one of the ready-made study choices. You can save what you like. YouTube doesn't allow a hidden player, so a small one stays on the screen while you change pages. You can drag it out of the way, flick it to a corner or change its size. The music stops when you lock your phone.
- **Look**: modelled on my.uacs.edu.mk, so it feels familiar to UACS students, with a light and a dark mode. It follows your device until you choose one. It's a student project, not an official UACS website.
- **Settings**: choose light or dark, download a backup file, restore from one (it asks before replacing anything), or delete all your data. The backup has your courses, projects, timetable, free time, plan, saved music and timer times. Your Minesweeper records and options aren't in it, and neither is the light or dark choice.

Everything is saved in your browser (localStorage). There is no account and no database, so the backup file is how you keep your data safe or move it to another device.

Cramless contacts other sites only for searches and music. An article search goes to Wikipedia. A music search goes to YouTube through one small server function, and the player loads from YouTube once you choose something.

## What changed from the proposal

All seven must-have features from [PROPOSAL.md](PROPOSAL.md) are built. These nice-to-have ideas changed or didn't get built:

- **Music**: I dropped Spotify. Without signing in you only hear previews, and a full player needs Spotify Premium and allows a small app like this only 5 users. You can move and resize the YouTube player, but not hide it at the edge of the screen, because YouTube doesn't allow a hidden player.
- **Study resources**: there's a Wikipedia search for every topic, but you can't add your own links, and there are no buttons for YouTube or docs.
- **Relax zone**: everyone gets the same seven daily puzzles, instead of ones picked from the games you play. I didn't build the cipher puzzles.
- **Flashcards**: I didn't build them.
- **Countdown**: it only shows your next exam. The proposal had one for each exam.

I didn't build any of the stretch goals: the reminder bot, the AI-generated questions and the shared study plans. The hosting moved from Netlify to Vercel (see [Deployment](#deployment)).

## How it's built

Angular 22 (standalone components, signals, zoneless), TypeScript in strict mode, the Angular CDK for drag and drop, Vitest for tests.

- `api/music.ts`: the only code that runs on a server (a Vercel Function). It searches YouTube there because the key has to stay secret.
- `src/app/<feature>/`: one folder per feature (`courses`, `projects`, `timetable`, `availability`, `plan`, `today`, `grades`, `focus`, `music`, `articles`, `onboarding`, `settings`), each with its store, pages and components.
- `src/app/planner/`: the planning algorithm and the readiness model, as pure TypeScript functions with no Angular, tested on their own. [How the planner works](#the-hard-part-the-planner) is explained below.
- `src/app/core/`: the domain types and the one storage service everything is saved through.
- `src/app/data/`: runtime validation of anything read from storage or files, because TypeScript types don't exist at runtime.
- State lives in services: a private signal, a read-only view, and methods that update it immutably.

The tests cover the planner, the readiness model, the stores, the validators and the pages, and run [axe-core](https://github.com/dequelabs/axe-core) on every page against the WCAG 2.x A and AA rules.

GitHub Actions runs the build and all the tests on every push ([checks.yml](.github/workflows/checks.yml)); the badge at the top shows the last result.

## The hard part: the planner

The planner answers one question: with these exams, this much work and this free time, what should I study on each day? It lives in [`src/app/planner/`](src/app/planner/), in plain TypeScript with no Angular.

### Why it's hard

Putting work into free time is easy when there's one course. With several, a good plan has to do things that pull against each other:

- Everything must be done before its own exam, but not weeks before it, or it's forgotten by then.
- Five exams in one week share the same evenings, and each course has its own limit on hours a day.
- A course that's hard and little known needs a head start, without pushing out the exams that come first.
- Real weeks don't follow the plan. After a missed session the plan has to change, but if everything moves every time, you stop trusting it.
- When the work doesn't fit, the student has to be told, and told how much.

### What goes in and what comes out

`buildPlan(input, today, existing)` in [plan.ts](src/app/planner/plan.ts) takes the courses, projects and availability, today's date, and the plan so far. It returns the study sessions, and a list of the work that isn't planned with the reason: the course has no exam date, or there wasn't enough time.

It never reads the clock or changes its input, so the same input always gives the same plan and the tests can rely on it.

### How a plan is made

1. **Work becomes tasks** ([tasks.ts](src/app/planner/tasks.ts)). Every topic that isn't marked "confident", and every project, gets a deadline and an amount of work. The work has to be done by the day before, so nothing is planned on the exam day itself. A topic marked "learning" needs only half of the hours it had left.
2. **Tasks are put in order.** The earliest deadline goes first. Work rated hard and little known is moved forward by *difficulty − knowledge* days, from 0 to 4. That only changes the order; the real deadline still applies.
3. **Study days are found** ([free-time.ts](src/app/planner/free-time.ts)). These are the days with free time, without busy days and public holidays.
4. **Existing sessions are kept** ([keep-sessions.ts](src/app/planner/keep-sessions.ts)), and their work is taken off the tasks (see re-planning below).
5. **Reviews go in** ([place-sessions.ts](src/app/planner/place-sessions.ts)). Each of the last 2 study days before an exam gets a review of up to an hour, at the first free time that day. They go in before new material, or there would be no room left for them.
6. **The rest is filled in, day by day.** Every free gap is filled from its start with the first task in the order that's still allowed that day. Sessions are 30 or 60 minutes.
7. **What's left over is reported**, with the reason.

A task is allowed on a day only within three limits: the course's hours a day, the optional limit for all courses together, and the **pace**. The pace is the work a course has left, divided by the study days left before its deadline, rounded up to half an hour. It's worked out again for every day, and it's what spreads the work out up to the exam.

The pace is a wish and the other two are rules. If work is still left after the first run, a second run places it without the pace. Otherwise the app would say that work doesn't fit while whole evenings are still free.

### An example

Databases has 5 hours of work (SQL 3, Normal forms 2) and an exam on Friday. Algebra has 4 hours and an exam on the next Tuesday. Both allow 2 hours a day, and every weekday is free from 17:00 to 20:00. To keep it short, there's one review day instead of two. This is what the planner gives:

| Day | Plan |
| --- | --- |
| Mon | SQL 1.5 h, Algebra 1 h |
| Tue | SQL 1.5 h, Algebra 1 h |
| Wed | Normal forms 1 h, Algebra 0.5 h |
| Thu | **Databases review** 1 h, Normal forms 1 h, Algebra 0.5 h |
| Fri | Databases exam, then Algebra 0.5 h |
| Mon | **Algebra review** 1 h, Algebra 0.5 h |

On Monday, Databases has 5 hours left and 4 study days. That's 1 hour 15 minutes a day, rounded up to 1.5 hours.

Now Monday is marked done, and the first hour of SQL on Tuesday is marked missed. The planner puts that hour into two free gaps, Tuesday 19:30 and Wednesday 18:30. No other session moves.

### Re-planning without moving everything

The plan is worked out again after every change, but it starts from the sessions that are already there:

- **Done, missed, pinned and past sessions never move.** Done work is taken off its topic. Missed work isn't, so it's still to do and gets planned again. The same goes for a past session that was never marked.
- **A planned session stays while it's still possible:** before its deadline, in free time, within the limits, and with work left for it to cover. If an exam moves or a day becomes busy, only the sessions that no longer work are replaced.
- **Only the left-over work is planned**, in the gaps around the sessions that stay.

Dragging a session to a full day is the hardest case ([move.ts](src/app/planner/move.ts)). The sessions there make room, the last ones of the day first and as few as possible. It tries with all of them staying, then with one fewer each time. Marked sessions, pinned sessions and reviews never make room. The work that was pushed out is then planned again like any other left-over work.

### How it got here

The first version sorted by deadline and filled the days. I ran it on my real courses and wrote down what it got wrong before changing anything. Every fix came with tests.

| What went wrong | What changed |
| --- | --- |
| Everything was finished weeks early, with nothing in the days before the exams | The pace |
| Saturdays had 9 hours of studying in a row | A limit for all courses together |
| Full study days on New Year and Orthodox Christmas | Public holidays are skipped |
| How well I knew a course made no difference | The order uses the ratings, "learning" halves the work, and reviews were added |
| The plan ignored a moved exam once something had been marked | Planned sessions are kept only while they're possible |
| Work was reported as not fitting with whole evenings free | The second run, without the pace |

The full story is in the DEVLOG, in the entries from 2026-12-06, 12-15, 12-17 and 12-22 (later).

### How it's tested

- [plan.spec.ts](src/app/planner/plan.spec.ts) has small cases for every rule, where the right answer can be worked out by hand.
- [real-week.spec.ts](src/app/planner/real-week.spec.ts) runs it on my five real courses. It checks what must be true of any plan: no session after its exam, outside free time or on top of another, no course over its hours a day, and every minute of work either planned or reported.
- One test makes 300 random weeks, plans each one, and plans it again from its own result. Nothing may change the second time. The weeks come from a fixed seed, so a failure can be repeated.
- [move.spec.ts](src/app/planner/move.spec.ts) and [readiness.spec.ts](src/app/planner/readiness.spec.ts) test moving sessions and the on track / needs attention / at risk rules.

### What it doesn't do

- **It isn't guaranteed to find the best plan.** It decides day by day and never goes back. In a very full week, starting a hard course early can push out easier work that would have fit. In return it's fast, and every session can be explained by a rule. The work that's pushed out is always reported.
- **It doesn't know what time it is.** In the evening it may still plan a session for that morning. It only knows the date.
- **The hours are the student's own estimates.** If those are wrong, so is the plan.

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

The music search needs a YouTube Data API key, set on Vercel as the environment variable `YOUTUBE_API_KEY`. You don't need one on your computer: `npm start` sends `/api` to the live site ([proxy.conf.json](proxy.conf.json)).

The project was first hosted on Netlify (https://cramless-uacs.netlify.app). That copy is frozen at an early version and is no longer updated; see the DEVLOG entries from 2026-11-23 and 2026-11-24 for why it moved.

## AI usage

I used **Claude Code** (an AI coding agent) throughout the project.

- **What it did:** helped read the course materials and scope the idea; ran `ng new`; wrote most of the code and the tests, one feature at a time, from my requests: the planner and its v2 rules, the stores, the pages, the timer, the grade calculator, Minesweeper, the timetable, moving sessions, the Wikipedia search, the music player with its server function, and the look based on my.uacs. It wrote first drafts of the proposal and of DEVLOG entries, set up hosting (Netlify, then Vercel) and the automatic checks on GitHub, ran `ng build` and `ng test` before calling a step done, and checked the pages in a browser. On the days I asked, it also made the commits.
- **What I did:** chose the project and what's in and out of scope; found and checked the UACS grading scale and the GPA rules against my own transcript; decided the rules (e.g. the plain-average GPA by default, rounding before the letter, breaks that start by themselves but rounds that wait for Start); reviewed the diffs, asked for changes, and edited the DEVLOG so it says what I think.
- **The rules it worked under** are in [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md): small steps, no new packages without asking, the planner as pure tested functions, every async state handled, AXE-clean and keyboard-usable pages, and no secrets or real grades in the repo.
- **What it didn't do:** nothing in the app calls an AI model at runtime. The only API key is the one for the YouTube search, and it's in Vercel's settings, not in the code.
