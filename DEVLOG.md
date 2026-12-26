# Cramless: development log

Short entries, written as I go. What I did, what I decided (and what I rejected), where AI helped or got it wrong, and where I got stuck.

## 2026-11-23: Picking the idea, scaffolding

**Worked on**
- Read through the course repo (Lectures 01–09) and the project guidelines, so I know what's graded: the process (git history, this log, the checkpoint, the change request) is 30%, and the "hard part" is 20%.
- Picked the project: **Cramless**, a study planner for the January exam session. You enter your courses, exam dates, topics and free time, and it builds a day-by-day study plan, then re-plans when you miss a session.
- Scaffolded the app with `ng new` (Angular 22, zoneless, CSS, no SSR, Vitest) and committed it untouched, so the history starts from zero.
- Added my own project rules to `CLAUDE.md` / `AGENTS.md`, on top of the Angular best practices that `ng new` generated.

**Decisions**
- Ideas I rejected:
  - *A 5-a-side team balancer with Elo ratings*: fun, but I'll actually use the planner during the exam session, so I can test it on my own real schedule.
  - *A Skopje air-quality dashboard*: depends on an external sensor API whose access I hadn't checked, and it could end up as "just charts".
  - *A real-time multiplayer quiz*: real-time sync bugs could eat the whole schedule.
  - *A bank-CSV budget tracker*: it's one of the guideline's own examples, so it's less original.
- Name: I first called it "Sesija" (Macedonian for exam session), then changed it to **Cramless** so students who don't speak Macedonian understand it.
- Angular instead of React/Vue, because it's what we covered and what I'll be asked about in the defense.
- localStorage first, behind one storage service. It's personal data, and the service means I can switch to Supabase if the change request needs sharing or a second user.
- The planning algorithm will be pure TypeScript with no Angular imports, so I can unit-test it on its own. That's the hard part of the project.

**AI**
- I'm using Claude Code (an agent). It read the course repo with me, suggested the project ideas and a timeline, and ran the scaffold.
- The GitHub connector Claude used couldn't create the repo (403, "Resource not accessible by integration"), so the repo was created through the GitHub website instead, and pushing over git worked normally.
- I put a rule in CLAUDE.md that the agent doesn't commit on its own. I review the diffs and make small commits, so the history shows my steps.

**Next**
- Write the proposal and send it by Nov 27.
- Write down my real courses and exam dates, to use as the first test data for the planner.

## 2026-11-23 (evening): Proposal and scope

**Worked on**
- Collected the real data for the proposal: my 5 courses, the timetable and the grading weights from my.uacs, topic lists from the Moodle course pages, and the finals week (Jan 18–25, 2027), reading week and holidays from the academic calendar.
- Wrote `PROPOSAL.md`.

**Decisions**
- I came up with a lot of extra feature ideas: phone reminders, a GPA / "what grade do I need" calculator, projects with deadlines, a readiness traffic light, generated practice questions, a relax zone with games unlocked by a study timer, a music player. I sorted them into must / nice / later, because the guidelines warn about projects that are too big for the timeline, and the grade depends on one hard part I can explain.
- The GPA calculator and the readiness colours went into **must have**. They're pure logic built on real grading weights, so they're testable and actually useful.
- **Phone reminders:** start with a Google Calendar `.ics` export, because Google Calendar already notifies the phone. A Telegram/Discord bot needs a server (a scheduled job plus a secret bot token), so it moved to later.
- **AI-generated questions:** later. They'd need a server-side proxy, because an API key in frontend code is public (Lecture 05). Self-written flashcards come first.
- **Wordle / Krillion / -dle games:** these sites block being embedded in an iframe, so they'll be styled launch cards that open in a new tab. Minesweeper and the cipher puzzles I build myself.
- **Music:** YouTube/Spotify embeds first. Full Spotify login needs OAuth, a registered app and Premium, so that's a stretch goal.
- I won't put real grades in the repo (it's public). The preset only has course names, the timetable and the grading weights, which are the same for everyone in my year.

**Open question**
- I need to check the exact UACS grading scale (points → letter → GPA) before building the GPA calculator.

## 2026-11-23 (late): The UACS grading scale

**Found:** the official table at https://uacs.edu.mk/grading-system

| Letter | Percent | MK grade | GPA |
|---|---|---|---|
| A | 96–100 | 10 | 4.00 |
| A– | 90–95 | 10 | 3.67 |
| B+ | 87–89 | 9 | 3.33 |
| B | 83–86 | 9 | 3.00 |
| B– | 80–82 | 8 | 2.67 |
| C+ | 77–79 | 8 | 2.33 |
| C | 73–76 | 7 | 2.00 |
| C– | 70–72 | 7 | 1.67 |
| D+ | 67–69 | 6 | 1.33 |
| D | 63–66 | 6 | 1.00 |
| D– | 60–62 | 6 | 0.67 |
| F | 0–59 | 5 | 0.00 |

Quality points = course credits × GPA value. All five of my 5th-semester courses are 6 ECTS.

**Checked against my own transcript on my.uacs** (grades not copied anywhere, only the formulas):
- QP is the exact product (6 × 3.33 = 19.98). The table on the website rounds it (it shows "20"), so the calculator should not copy the table's QP column.
- **Surprise:** the GPA that my.uacs shows is the plain average of the course GPA values, not total QP ÷ total credits. It only makes a difference when a course isn't 6 ECTS (Macedonian Language is 2 ECTS), but there the results differ. The policy page suggests credit-weighting.
- A failed course that was retaken in the make-up session counts only with its new grade. The F attempt drops out of the averages.
- Percentages are shown as whole numbers, so the final percentage is probably rounded before the letter is assigned. I'm not sure whether it rounds or truncates.
- The "Grade 5–10" average on the transcript doesn't match a simple average of the mapped MK grades. I couldn't work out how it's calculated, so it's out of scope for now.

**Decisions**
- The calculator uses this table as a typed constant (`GRADE_SCALE`), with the percent→letter mapping as a pure function and unit tests at every boundary (59/60, 62/63, 95/96, …).
- **Default GPA mode is the one my.uacs shows (plain average)**, because that's the number students see and will compare against. The credit-weighted mode is a setting. Both get tests that reproduce real transcript totals.
- Before relying on it, I'll ask at the student office (or the professor) which GPA formula is official, and whether final percentages are rounded or truncated.

## 2026-11-23 (night): Deployed early

**Worked on**
- Added `netlify.toml` (build command, publish folder `dist/cramless/browser`, Node 24, and a `/* → /index.html` rewrite so deep links don't 404). Connected the repo on Netlify; every push to `main` now deploys.
- Live at https://cramless-uacs.netlify.app. Checked with curl: `/`, `/courses/3` and a made-up path all return the app (200), and `favicon.ico` still comes back as an image, so real files aren't swallowed by the rewrite.

**Got stuck / surprises**
- `cramless.netlify.app` was already taken, so the site is `cramless-uacs`.
- The first deploy was **private** by default (401, Netlify login page). New Netlify projects start team-only now. I switched the visibility to Public in the project settings, because the guidelines say the app must be publicly reachable. Lesson: check the live URL from outside the account (curl or a private window), not only in the dashboard preview.
- Netlify auto-detected Angular and added `@netlify/angular-runtime`. The app has no SSR, so it's not needed. I'll check whether it can be removed without breaking the build.

**Decisions**
- Netlify instead of GitHub Pages: the SPA fallback is one rule in a committed file (on Pages it needs a `404.html` copy trick), and there are preview deploys for pull requests.
- The build config lives in `netlify.toml` in the repo, not only in the dashboard, so it's versioned and reviewable.

## 2026-11-23 (late night): Host credits, empty shell

**Hosting**
- Found out Netlify's free plan is credit-based: 300 credits a month, **15 per production deploy**, so about 20 deploys a month. When they run out, every site on the account is paused. With small, frequent commits that would last about a week. Staying online costs almost nothing; deploys are what cost.
- Decision: move to **Vercel** (free Hobby plan: deploys don't cost credits, up to 100 a day). Added `vercel.json` with the same build and an `index.html` rewrite for deep links. I haven't imported the project on Vercel yet; its first deploy will be the first real feature.
- In the meantime I **stopped builds on Netlify**. The current version stays live, so the professor can review that link, but pushes no longer cost credits (270/300 left). I'll switch the README link after the review.

**Shell**
- Removed the `ng new` welcome page (and `app.html`/`app.css`). The root component is now an inline-template shell: header, one `<main>` with `<router-outlet>`, a footer, and a skip link for keyboard users.
- Kept it deliberately empty. No nav links or routes until the proposal is approved, because those depend on which features he accepts.
- Global styles: colour tokens for light and dark mode, and a visible `:focus-visible` outline (accessibility is graded).
- The generated test checked for "Hello, cramless" and would have broken. I replaced it with 3 tests on the shell: the brand in the header, exactly one `<main>` containing the router outlet, and the skip link pointing at `#main`.
- Checked in the browser: dark and light mode, phone width, the skip link appears on the first Tab, no console errors.

## 2026-11-24: Switched hosting to Vercel

**Worked on**
- The professor will look at the proposal on Friday, so I'm not waiting with the host switch. Imported the repo on Vercel; it read `vercel.json` (preset "set by vercel.json") and the first production deploy took 23 seconds.
- `cramless.vercel.app` was taken by someone else, and Vercel gave the project `cramless-sigma.vercel.app`. I renamed it to **`cramless-uacs.vercel.app`** so it matches the old Netlify name; the old address now redirects (307).
- Checked from outside the account with curl: `/`, `/courses/3` and a made-up path all return the app (200), `favicon.ico` comes back as an image, and the served JS bundle contains the new shell. Unlike Netlify, the Vercel production URL was public straight away.
- README now points to the Vercel URL. I deleted `netlify.toml`, since nothing reads it any more (no dead config). The Netlify site still serves its last deploy, but its builds are stopped, so it costs nothing and won't change.

**Lesson**
- A "free" host can have a deploy budget that doesn't fit a commit-often workflow. Next time I'll check the pricing model before connecting the repo, not after two deploys.

## 2026-11-29: Approved; domain types and the UACS preset

**Approved**
- The professor approved the proposal as it is, no changes. He said the gap before approval is fine, so I'm starting Week 1 two days late and catching up.
- Plan changes: I'll submit on **Dec 25**, two days before the deadline, so there's time to check everything. The defense is optional, so I'm not signing up unless he calls me.

**Moved to my PC**
- Cloned the repo on my desktop PC instead of copying the laptop folder (`node_modules` and the build caches get recreated anyway).
- Stuck: Windows wouldn't rename the folder because the Claude session was running inside it. I copied the project to `C:\` under its full name instead. OneDrive turned out not to be installed at all, so nothing was syncing it.
- Surprise: the newer npm blocks packages' install scripts until you approve them. esbuild needs its script, so I approved it, which added `allowScripts` to `package.json`.

**Domain types** (`src/app/core/models.ts`)
- Dates and times are strings (`"2027-01-18"`, `"16:00"`), not `Date` objects. They survive JSON unchanged, and a local date has no time zone, so it can't move by a day.
- A study session points at either a topic or a project: a discriminated union on `kind` (Lecture 04).
- Dropped the `Assessment` type I had planned: the exam date on the course and the grade components already cover it.
- Added `hoursPerDay` per course. My rule of thumb is 2.5–4 hours a day on a subject, and at least 2, but everyone studies differently, so the app will ask. This is the *pace*; a topic's estimated hours are the *total* work. I'd mixed the two up at first.

**The preset** (`public/presets/uacs-cs-sem5.json`)
- The 5 courses with their topics, the grading weights from my.uacs, the weekly timetable, the academic calendar and the Internet Programming project (due Dec 27).
- It's in `public/`, not imported into the code, so the app will load it over HTTP during onboarding. That's a real async step with loading and error states.
- Gaps in the real data: no exam dates yet (set to `null` until they're announced), no grading published for Data Security and ADSS (empty lists), and the Data Security lessons have no titles yet ("Lesson 1–8").
- Hours per topic are my first guesses (2–4 h each); the user can change them.
- Found while typing the calendar: Epiphany (Jan 19) is inside finals week.

**The validator** (`src/app/data/parse-preset.ts`)
- `parsePreset(unknown)` checks every field and returns either the preset or a list of errors with paths, like `courses[2].topics[0].estimatedHours: expected a number from 0.5 to 200`. It reports every problem at once, not just the first.
- It also checks rules across fields: dates that exist (no Feb 30), end after start, grade weights adding up to 100, unique ids, and timetable entries pointing at real courses.
- Comparing `"YYYY-MM-DD"` and `"HH:MM"` strings with `<` works because they're zero-padded, so I don't need `Date` for that.
- 31 new tests: the real file passes; then each test breaks one thing and checks the exact message. 34 tests in total.

**AI**
- Claude's first validator draft typed a helper "for availability blocks later". Nothing uses those yet, so I took it out: no code for features that don't exist.
- The dev server didn't serve the new JSON until I restarted it, because files added to `public/` while it's running aren't picked up.

## 2026-12-01: Storage, the course store, backup files

I couldn't get home on Nov 30, so this is that day's work, one day late.

**Worked on**
- `StorageService` (`src/app/core/storage.ts`): the only code that touches localStorage. Keys are versioned (`cramless.v1.courses`), so if the saved shape changes later, old data won't be read as the new shape.
- Reading returns one of four states instead of throwing: `missing` (first visit), `ok`, `corrupt` (with the validator's errors) or `unavailable` (the browser blocks storage). The UI will need these for its empty and error states.
- `CourseStore` (`src/app/courses/course-store.ts`), the Lecture 09 pattern: a private signal, a read-only `courses` view, and `add` / `update` / `remove` / `replaceAll`, which always build a new array.
- `toBackupFile` / `readBackupFile`: export and import as JSON. A backup has the same shape as a preset, so there's one file format and one validator. The download button and file picker come with the settings page.
- 19 new tests (53 in total): storage states, including a full and a blocked storage (faked with `vi.spyOn`), the store's immutable updates, a backup round trip, and broken files.

**Decisions**
- **Corrupt data isn't thrown away.** If the saved courses fail the check, the store starts empty and reports why, but the bad text is copied to `cramless.v1.courses.broken` first. Otherwise the next change would overwrite the only copy.
- **Saving in each method, not in an `effect`.** I'd planned an `effect` that saves whenever the signal changes. Calling save inside the update methods is simpler to follow and to test: the data is saved by the time the method returns, without `TestBed.tick()`. It also doesn't write back the data it just loaded.
- **A failed save doesn't fail silently.** The change stays in memory, and `saveFailed` becomes true so the UI can warn.
- New courses get their id from `crypto.randomUUID()`.

**Mistake caught**
- My first version kept `ParseResult` in `data/parse-preset.ts`. The storage service in `core/` then had to import from `data/`, which is backwards: the basic layer shouldn't depend on a feature file. I moved the type to `core/parse-result.ts`.
- To check saved courses, I reused the preset's course checker (`parseCourses`) instead of writing a second one, so both places follow the same rules.

**Not done yet**
- Nothing in the UI uses the store yet; it's checked by tests only. Onboarding and the course list come next, after the routes.

## 2026-12-01: Routes and the nav

Later the same day, the step that was actually planned for Dec 1.

**Worked on**
- Routes in `src/app/app.routes.ts`: `/` (today), `/courses`, `/courses/:id`, `/availability`, `/settings`, and `**` for any other address, which shows a "Page not found" page. `**` has to be last, because routes are matched in order.
- The courses feature has its own `courses.routes.ts`, mounted under `/courses` with `loadChildren`.
- Every page is lazy-loaded (`loadComponent` / `loadChildren`). The build output shows each page as its own small file, which the browser downloads only on the first visit.
- Each route sets the tab title ("Courses · Cramless"), which screen readers announce when the page changes.
- `withComponentInputBinding()` in `app.config.ts`: the `:id` from the address arrives as the course page's `id` input. The page looks the course up in `CourseStore` with a `computed`, and shows "Course not found" for an unknown id.
- The pages are placeholders for now (a heading and a sentence each). The real content comes in the next steps.
- A nav in the shell (`app.ts`), labelled "Main". The current page's link gets `aria-current="page"` and is bold and underlined, so it isn't marked by colour alone. On a phone the nav wraps below the app name.
- 12 new tests (65 in total): every address shows the right page and title, unknown addresses show "Page not found", the `:id` reaches the course page, an unknown course id shows "Course not found", the nav links, `aria-current`, and the focus move.

**Decisions**
- **Focus moves to the page content after each navigation.** Otherwise a keyboard user who follows a link stays in the header and has to tab through it again. Not on the first page load, because there focus should stay where the browser puts it.
- **`pathMatch: 'full'` on the empty path.** Every address starts with `''`, so without it the today route would match everything.
- **Today's link needs exact matching** for `routerLinkActive`, or it would be marked active on every page. The other links aren't exact, so `/courses/csci-3511` still marks "Courses".
- **No hamburger menu.** Four short links fit on a 375px screen, so a toggle button would only add a click and more ARIA to get right.

**Mistakes caught**
- The first build failed: Angular can't set a `viewChild` on a `#private` field (`NG1053`). I used TypeScript's `private` for that one field.
- Claude's first test helper used a testing class that doesn't exist (`ApplicationRefWaiter`). The type check would have caught it; it was replaced with `fixture.whenStable()` before running anything.
- A test expected "CSCI 3511", but the preset uses "CSCI-3511". I checked the file and fixed the test, not the data.

**Not checked**
- In the browser I clicked through the nav, checked the titles, `aria-current`, the focus move, the not-found page and the phone width. I haven't done a full keyboard tab-through, an AXE scan, or a check in light mode yet.

## 2026-12-02: Onboarding, the course list and the course page

**Worked on**
- **Onboarding** (`src/app/onboarding/onboarding-panel.ts`): while there are no courses, the Courses page offers the UACS 5th-semester preset. It's fetched from `public/presets/` with `httpResource` (Lecture 10), so it's a real async step with three states: "Loading the preset…", an error with a **Try again** button, and the list of the 5 courses with a **Start with these 5 courses** button.
- The validator is the resource's `parse` step. If the file downloads but fails the checks, `parse` throws a `PresetInvalidError` carrying every problem, and the page lists them. A network error shows "check your connection" instead.
- **Course list**: a grid of `CourseCard`s (one column on a phone). Above it, warnings that screen readers announce (`role="alert"`) when the saved courses were corrupt, when the browser blocks saving, or when the last change couldn't be saved. These use the states `StorageService` and `CourseStore` already report, so storage problems are never silent.
- **Course page** (`/courses/:id`): the exam, ECTS, daily pace and total work, the topics (`TopicRow`) and a grading table. A score of `null` shows as "Not graded yet", which isn't the same as 0. Data Security and ADSS say their grading isn't published yet.
- Small pure helpers in `course-summary.ts` (total hours, topics per status, status labels, "1 hour" / "2 hours").
- `provideHttpClient(withFetch())` in `app.config.ts`, which `httpResource` needs. It comes with `@angular/common`, so no new package.
- A `--danger` colour for errors. I measured the contrast: 6.5:1 in light mode and 7.3:1 in dark, so it passes WCAG AA.
- 20 new tests (85 in total). The onboarding tests fake the server with `HttpTestingController`: loading, a valid file, a file with `version: 2`, and a network error followed by a successful retry.

**Decisions**
- **The empty state is the onboarding.** Instead of a separate first-run screen, the empty course list offers the preset. "Start empty" needs no button, since an empty list is where you start; tomorrow's "Add a course" button is that path.
- **The preset is shown before it's used.** The panel lists the 5 courses, and nothing is saved until you click. That also means no `effect` reacting to the download.
- **`TopicRow` uses the selector `li[app-topic-row]`**, so the component sits on the `<li>` itself and the page keeps a real `<ul><li>` list. With a normal `<app-topic-row>` element between them, the list would be broken for screen readers.
- **Focus after starting.** Clicking the button removes the panel, button included, so focus would drop to the page body. It moves to the "Courses" heading instead.
- **No loading state for the course list itself.** Courses come from localStorage synchronously, before the page shows, so there's nothing to wait for. Only the preset download is async.
- Only the courses are taken from the preset for now. Projects, the timetable and the calendar get their stores later.

**Mistakes caught**
- The tests hung for 5–10 seconds and failed. `fixture.whenStable()` waits for open HTTP requests, and with the fake server a request only finishes when the test answers it. Before the answer I use `TestBed.tick()`, which runs change detection without waiting.
- Claude's first "save failed" test checked nothing (`expect(el).toBeTruthy()` after some strange code). I rewrote it to check the warning text and that the 5 cards are still shown.
- The cards first said "27 hours in total, 2 a day". Now it's "2 hours a day".

**Not checked**
- The error states only in tests, not in the browser. No AXE scan or light-mode check yet. The deep link on Vercel (a reload on `/courses/csci-3701`) should work because of the rewrite in `vercel.json`, but I haven't tried it on the live site.

## 2026-12-03: Signal Forms for courses, topics and projects

**Worked on**
- Add and edit forms for courses, topics and projects, built with Signal Forms (`@angular/forms/signals`). Each form has its own address: `/courses/new`, `/courses/:id/edit`, `/courses/:id/topics/new`, `/courses/:id/topics/:topicId/edit`, and the same for projects.
- The course form asks **"How many hours a day do you want to study this course?"**, with a hint that 2 to 4 is a good range. A new course starts at 2, since I think everyone should get at least 2 hours a day on a subject.
- "Add a course" on the course list. When the list is empty it's the "start empty" option next to the preset, which finishes yesterday's onboarding.
- A new `ProjectStore` (same pattern as `CourseStore`), `addTopic` / `updateTopic` on `CourseStore`, and a Projects section on the course page. Onboarding now loads the preset's project too.
- A shared `FieldErrors` component that shows a field's messages.
- 59 new tests (144 in total).

**How the forms are built**
- Each form has a plain file next to its feature (`course-form.ts`, `topic-form.ts`, `project-form.ts`) with three things: the shape of the form values, functions that turn a course into form values and back, and the validation rules (`schema`). The page component only connects them to inputs. That made the rules testable without rendering anything: the tests build a real form around a value and check each field's messages.
- Number inputs are `number | null` in the form, because an empty number input gives `null`. Dates and times stay strings: `<input type="date">` gives `"2027-01-18"`, the same ISO format the model uses.
- The form's values live in a `linkedSignal` that starts from the course being edited. A plain `signal` didn't work, because the route's `id` input isn't set yet when the class is created.
- `[formRoot]` on the `<form>` turns off the browser's own validation popups and runs our submit on Enter or the button.

**Decisions**
- **Errors appear after a field is touched or the form is submitted**, not while typing. Each input points at its error list with `aria-describedby` and gets `aria-invalid`, so a screen reader reads the error with the field.
- **A failed submit moves focus to the first broken field** (`errorSummary()[0]...focusBoundControl()`), so keyboard users don't have to look for it.
- **No two courses with the same code**, compared ignoring case and spaces. The rule reads the other courses' codes through a function, so it always sees the current list.
- **The exam is both a date and a time, or neither.** A date without a time is almost certainly a mistake.
- **One file for the number limits** (`core/limits.ts`): the forms and the file validator both use it, so a value a form accepts always loads again.
- **Projects are added from their course's page**, so the form doesn't need a course dropdown. A project can't be edited through another course's address.
- **No delete yet.** Add and edit were today's step; delete needs a confirmation and comes later.

**Mistakes caught**
- **A title of only spaces passed `required`.** Saving trims it to `""`, and the storage validator then rejects the whole saved list as corrupt on the next visit. I only noticed because I'd started writing a test that expected it to pass. Text fields now use `requiredText`, which keeps `required` (for the `required` attribute screen readers announce) and adds a check for blank text.
- Three of the first component tests were wrong, not the code: one expected no `aria-invalid` attribute when it's `"false"`; one read the page before Angular re-rendered it (without zone.js you have to wait with `whenStable()`); and one fired only `change` on the dropdown, when browsers fire `input` too, which is what the form listens to.
- "Up to 1 hours a day" was possible once the pace became editable, so the course page now uses `formatHours`.

**Checked in the browser**
- With the keyboard only: Enter on an empty form shows the errors with focus on the first one; filling it in with Tab and Enter saves and opens the course; a topic's status can be picked with the arrow keys. Enter inside a dropdown doesn't submit, which is normal browser behaviour, so you Tab to the button.
- The edit form at phone width, and no console errors. Not checked yet: AXE and light mode.

## 2026-12-04: How well I know it, and how hard it is

**Worked on**
- Two questions for every course and topic: **"How well do you know it?"** (1 = don't know it yet, 5 = know it well) and **"How hard is it for you?"** (1 = easy, 5 = very hard). The planner will use them later to decide where the time goes.
- A shared `RatingInput` component (`shared/rating-input.ts`) used for all four questions.
- On the course page the course's two answers are saved as soon as you pick a number. Topics are rated in the topic form, in an optional "How do you feel about this topic?" group, and the topic row shows "Know it 2/5 · Difficulty 4/5".
- 17 new tests (161 in total).

**How the rating works**
- It's five real radio buttons in a `<fieldset>` whose `<legend>` is the question. The radios are invisible and drawn as numbered boxes, so the keyboard (Tab into the group, arrow keys to change) and screen readers work with no extra code. Number 1 and 5 have a hidden ", don't know it yet" / ", know it well" in their label, so the ends of the scale are read out, not only shown.
- The value is a `model()`, so the same component works both ways: `[(value)]` / `(valueChange)` on the course page, and `[formField]` in the topic form. For the form it implements Signal Forms' `FormValueControl`: a `touch` output when focus leaves and a `focus()` method, so a failed submit can jump to it like any other field.
- Two ratings on one page need different radio group names, or picking in one would clear the other. Each one gets its own `rating-N` name unless the form gives it one.

**Decisions**
- **Course ratings save immediately**, with no Save button, because they're on the course page and not in a form. The page says so under the heading.
- **A topic is rated on both questions or not at all.** Half a rating is refused with "Answer this too, or clear the other rating." under the missing one, and focus goes there. In the form each question has a Clear button so you can take a rating back.
- **Saving a topic replaces it** (`replaceTopic`) instead of merging changes into it (`updateTopic`). With a merge, clearing both ratings left the old assessment in place, because "no assessment" is a missing key and a merge keeps what isn't given.
- The error list is linked with `aria-describedby` on the fieldset itself, not on the `<app-rating-input>` tag, which screen readers don't treat as a control.

**Mistakes caught**
- The cleared rating that came back after saving (the merge above). A test for clearing caught it.
- I ran prettier on all the spec files and it reformatted six files I hadn't touched. I reverted those with `git checkout` so the diff only has today's changes.
- The Clear button stretched across the whole form, because the form's fieldsets are a grid. Fixed with `justify-self: start`.

**Checked in the browser**
- On the course page with the keyboard only: arrow keys change the rating, and localStorage has the new value straight away. Tab moves from one question to the next.
- In the topic form: rating only one question and saving shows the error with focus on the missing answer; Clear on both and saving removes the rating; rating both shows it in the topic row.
- Phone width (no sideways scrolling) and no console errors. Not checked yet: AXE and light mode.

## 2026-12-06: Planner v1 and what it gets wrong

**Worked on**
- `src/app/planner/plan.ts`: `buildPlan(input, today)`, the first version of the study planner. Pure TypeScript with no Angular imports: courses, projects and free time go in, study sessions come out, plus a list of the work that didn't fit and why (`no-exam-date` or `out-of-time`).
- `src/app/planner/dates.ts`: day and time arithmetic on the app's date strings.
- Tests first: 13 rule tests (`plan.spec.ts`), 6 tests on my real courses and week (`real-week.spec.ts`), and 13 date tests. 32 new, 229 in total. Nothing uses the planner in the UI yet; the week calendar comes on Dec 8.

**How v1 works (greedy, earliest deadline first)**
1. Every topic that isn't "confident", and every project, becomes a task with a deadline: the exam date or the project deadline. Work must be done by the day before, so nothing is planned on the day itself.
2. Tasks are sorted by deadline.
3. Day by day from today, each free block is filled from its start. Each session goes to the first unfinished task in deadline order whose course still has time left under its "hours a day". A course's projects share its hours a day.
4. Sessions are 30 or 60 minutes. Busy days are skipped.

**Decisions**
- **A course without an exam date isn't planned and is reported instead.** Guessing a date would give a plan that looks fine but is built on nothing.
- **Sessions come in half-hour steps.** My first test with a 45-minute block failed: the planner made a 45-minute session and then had a 15-minute piece left over that was too short to place. Rounding down to 30 fixed it, and since topic hours are in half hours, nothing tiny is ever left.
- **Day maths is done in UTC**, so a daylight-saving change can't make "the next day" land on the wrong date.
- **The real-data tests check rules, not exact sessions**: before the exam, inside a free block, never two at once, never over a course's hours a day, every minute either planned or reported. The exact plan will change in v2; these rules shouldn't.
- The exam dates in the real-data test are stand-ins spread over the official exam week (18–25 January), because UACS hasn't announced them. The free time is my week as I described it in the plan, until I enter my real one on the Availability page.

**Where v1 does something stupid** (run on the preset, my week and the stand-in exam dates, from today)
1. **It finishes everything far too early.** Data Security is done on Dec 24 for an exam on Jan 18, and nothing at all is planned in the three weeks before the exams. It's the opposite of cramming, but just as bad: no revision in the days that matter, and I'd forget it all.
2. **Weekends are 9 hours straight**, 11:00–20:00 with no break, because each course has a daily limit but the day as a whole doesn't.
3. **Holidays are ignored.** Full study days are planned on Christmas (Dec 25), New Year and January 6–7, and the winter break doesn't give extra free time even though there are no classes.
4. **With the preset as it is (no exam dates yet), only the project is planned.** All 162 hours of course work are reported as "no exam date". The UI will have to make that very obvious.
5. **Today's sessions ignore the time**, so at 18:00 it still plans an 11:00 session for today.
6. **The self-assessment, ECTS and "learning" status are ignored.** A topic I'm halfway through counts as much as one I haven't started.
7. Internet Programming topics only start after the project deadline (Dec 27), because the project takes the course's 2 hours a day until then. Correct by the rules, but worth remembering.

Tomorrow's step is to fix the worst of these with a test first. I think it's number 1.

**Not checked**
- Nothing in the browser today: the planner isn't shown anywhere yet.

## 2026-12-10: Readiness: is each course on track?

**Worked on**
- `src/app/planner/readiness.ts`: `readiness(course, plan, today)`, a pure function that says if a course is green, yellow or red, with the reason as one sentence. It lives next to the planner because it reads the planner's output.
- The course cards now show it: "On track.", "Needs attention." or "At risk." in bold, then the reason, with a coloured edge.
- Tests first: 11 rule tests (`readiness.spec.ts`) and 1 page test that the cards get it from the same plan as the week. 12 new, 287 in total.

**The rules** (the first one that applies wins)
1. No topics, or no exam date → yellow, because there's nothing to plan.
2. Every topic confident → green.
3. Some of the course's work doesn't fit before the exam → red.
4. A session in the last 7 days was missed or never marked → yellow.
5. Otherwise green, with "x of y hours done".

**Decisions**
- **"Progress" isn't a separate input.** The plan already knows which sessions were done, and topics have their confident status. So the function takes the plan instead of a fourth argument. Done hours can't go over the total, because a topic marked confident would otherwise count its done sessions twice.
- **Not fitting beats missed sessions.** Missing the work before the exam is what actually costs marks, so it's checked first and is the only thing that makes a course red.
- **A missed session is forgotten after 7 days.** Re-planning (yesterday) already moved its work, so it's only a warning sign. One bad day shouldn't keep a course yellow for the rest of the semester. Today's sessions don't count, because the day isn't over.
- **A session I never marked counts like a missed one.** I can't know if I did it, and it nags me to mark them.
- **The colour is never the only signal.** Every card says the level and the reason in words, and red also has a thicker edge. The two new colours (`--ok`, `--warn`) are only used for that edge and are over 5:1 in both light and dark mode, though 3:1 is enough for a border.
- **Readiness is worked out on the course list page,** not in the card, so the card only shows what it's given.

**Mistakes caught**
- The green card first said "On track. On track: 0 of 28 hours done." The reason doesn't repeat the label any more.
- The space after the bold label was doubled (a space plus a margin). Removed the margin.
- Prettier rewrapped two alert messages and the font list in `styles.css`, which I hadn't changed. I put them back so the diff is only today's work.
- To check the tests weren't passing by accident, I turned the red rule off for a moment: both red tests failed.

**Checked in the browser**
- The preset with stand-in data: two exam dates in January, one on Saturday, free time every evening, and one missed session yesterday. That gave one green, one red (23 hours don't fit before Saturday) and three yellow cards, each with the right reason.
- Dark and light mode, phone width (no sideways scrolling), and no console errors. Not checked: AXE.
## 2026-12-12: The Today page, an audit, and rehearsing the checkpoint demo

I did Saturday's and Sunday's steps together today, so the checkpoint on Monday has a buffer day.

**Worked on**
- **The Today page (`/`)** was still a placeholder. It now shows today's sessions (they can be marked done or missed, like on the week), a countdown to the next exam, and the courses that are at risk with the reason. With no courses it sends you to the Courses page, where the preset is offered.
- `nextExam(courses, today)`: a pure function for the countdown (the earliest exam that isn't over; a tie on the same day goes to the earlier start), plus a `daysBetween` date helper. Both have tests.
- **axe-core in the tests** (yesterday evening): every page is rendered with the preset data and checked against the WCAG 2.x A/AA rules. It found nothing in the app. Colour contrast is off there because jsdom doesn't draw anything; I checked contrast in the browser instead.
- The README now says what the app does, how the folders are laid out and what the tests cover. It still said "empty app shell".

**Decisions**
- **The mark message moved into `PlanStore`.** Both the Today and the Week page mark sessions and say what happened ("Marked … as missed. It's planned again in your free time; nothing else moved."), so it's one method instead of a copy in each page.
- **Only red courses are listed on Today.** Yellow is mostly "no exam date yet" with the preset, which would fill the page with five warnings on the first day. The course cards still show all three levels.
- **No loading spinner on Today**, because everything comes from localStorage, which is read synchronously. The only thing that really loads is the preset file, and the onboarding panel already shows loading and error states for it.

**The loading/empty/error audit** found two silent failures:
- Saving a project goes back to the course page, which only warned when a *course* couldn't be saved. A failed project save showed nothing. Now it warns for either.
- Today and Week say "some saved data couldn't be read, see the Courses page", but the Courses page only explained broken *course* data. It now explains broken project data too.

**Rehearsing the demo** (empty browser → preset → exam date and free time through the forms → Today → mark missed) found a real bug: **marking today's session missed didn't change the course's readiness.** Rule 4 ignored all of today's sessions, because an unmarked one may still happen. But one I marked missed is known now, so it should count. Wrote the failing test first, then fixed it: today's sessions count once marked missed.

**Mistakes caught**
- Prettier rewrapped lines in the week page I hadn't touched. I put them back so the diff is only the real change.
- While setting up stand-in data I wrote availability blocks without ids by hand. The app said the saved data couldn't be read and showed every course as at risk (no free time at all), which is the right behaviour, so I kept it as a check of the error state.

**Checked in the browser**
- The whole demo flow from an empty browser, through the real forms. The first run, the countdown ("Databases 2 in 7 days"), marking done and missed (focus stays on the session, and the hours that don't fit went from 13 to 14), and phone width (320px, no sideways scrolling).
- 329 tests pass and the build is clean.
- Not checked: a screen reader. The Settings page is still a placeholder (backup and import come later).

## 2026-12-12 (later): Backup and restore, and a screen-reader pass

Closing what the first entry today listed as not done, so the checkpoint has no loose ends.

**Worked on**
- **The Settings page** was still a placeholder, although export/import was planned back on Nov 29 (only the file format and its validator were built then). It now has "Download a backup", "Restore from a backup" and "Delete all data".
- `BackupService` puts all the stores into one backup, restores one, and deletes everything. 12 new tests (service, page, file format); 342 in total.

**Decisions**
- **The backup format had a hole:** it was the preset's shape, which has no place for free time, busy days or session marks. A backup would have quietly lost them. `Backup` now extends `Preset` with optional `availability` and `sessions`, checked by the same validators that check them in storage. Every preset file is still a valid backup, and restoring a preset keeps your own free time.
- **A broken file changes nothing** and lists every problem, linked to the file input with `aria-describedby`.
- **Delete asks first**, inline instead of a browser `confirm()`, and focus moves to "Yes, delete everything" (and back to "Delete all data" after Cancel or deleting), so a keyboard user never loses their place.

**Mistakes caught**
- The red delete buttons used `var(--danger)`, which in dark mode is a light red: white text on it is about 2:1. The axe tests can't see colour in jsdom, so it was the screenshot that caught it. They use the light-mode red (6.5:1) in both modes now.

**Screen reader**
- There's no NVDA on my PC, and Narrator only speaks, so I went through what a screen reader gets: the accessibility tree and where focus goes. Navigation moves focus to the page, the active nav link has `aria-current="page"`, every button and radio has a name that says what it does, marks and saves are announced through status regions, and form errors move focus to the first one.
- Found two things: every course page had the tab title "Course · Cramless", so all courses sounded the same when opened (now "CSCI-3701 Internet Programming · Cramless"). And the Today and Week pages had a `<header>` inside `<main>`, which some readers may list as a second banner (now a plain `div`).
- Still to do by ear: a few minutes with Narrator (Ctrl + Win + Enter) on Today and the week page.

**Checked in the browser**
- A full backup → delete → restore round trip: 5 courses, 1 project and 7 free-time blocks came back. Delete by keyboard only, dark and light mode, phone width.

## 2026-12-15: No change request, so planning Planner v2 instead

**What happened**
- No change request was given at the checkpoint on Dec 14. The guidelines say it's given then and that it counts towards the process grade, so I'll ask the professor whether one is still coming. Until then, Dec 15–18 (reserved for it) are free.
- The plan for those days: keep one day as a buffer in case the change request arrives late, and start Planner v2 early. Today, like the change-request day was meant to be, is analysis before code.

**Planner v2: what's still wrong with v1** (the Dec 6 list, checked against the code today)
1. Everything finished far too early → **fixed** on Dec 7 (the daily pace spreads work up to the deadline).
2. Weekends are 9 hours straight → **still open.** Each course has a daily limit, but the day as a whole doesn't.
3. Holidays and breaks are ignored → **still open.** `plan.ts` uses the weekly blocks and busy days, but not the university calendar (its own comment says so).
4. The preset alone plans almost nothing → **handled in the UI** (the week page and course cards say "no exam date yet").
5. Today's sessions ignore the time of day → **still open.**
6. Self-assessment, ECTS and "learning" are ignored → **still open.**
7. IP topics wait for the project → correct by the rules, no change.
- Also still missing from the original v2 list: **review sessions** in the last days before each exam, and **pinned sessions** (the `pinned` field exists in the model and the validator, but the planner always sets it to `false`).

**What v2 will change, and where**
- `src/app/planner/plan.ts` only, plus `plan.spec.ts`. The planner is the only thing that changes; the pages, stores and storage format stay as they are, because they only read `Plan`. That's the point of keeping it pure.
- **#3 calendar:** holidays and the exam period count as days with no classes, and breaks too; the input already has `availability.calendar`, so no new data is needed. Open question: should a holiday be a free day (no study) or a day with more free time? I'll start with "no study on public holidays, normal blocks in breaks", because that's what I'd actually do.
- **#2 a daily cap:** a total "hours a day" for all courses together, so one day can't take 9 hours. This needs one new setting, stored with the availability.
- **#6 weights:** topics that are "learning" need less time than "not started" (say 50%), and a course I rated hard or don't know well gets its sessions earlier. Weights stay simple numbers I can explain.
- **Review sessions:** the last 2 study days before an exam get one review session for that course, instead of new material.
- **Pinned sessions:** a pinned session is kept like a done one when re-planning.
- **#5 time of day:** skipped for now. The page has no clock (the app only knows the date, on purpose, so it can be tested), and it's the least harmful of the failures.

**How it will be tested**
Every rule gets a test first, from small made-up inputs like the v1 tests, plus one run on the real preset week (`real-week.spec.ts`) to check nothing absurd comes back. The existing 342 tests must keep passing; the re-planning tests in particular, since "a missed session doesn't move other days" must still hold.

**Not done today:** no code changed; this entry is the whole step.

## 2026-12-17: Planner v2 is done (and catching up on Dec 16)

**Dec 16, part 1** (committed that day, logged here): no study on public holidays from the university calendar, an optional "hours a day, all courses together" limit on the Availability page, and pinned sessions on the week view. Each rule got a test first; six of the new tests failed on the v1 planner, which is how I know they test something.

**Dec 17, part 2: the self-assessment finally matters.**
- **"Learning" topics need half their hours**, rounded up to a half hour. Simple, and I can change the 50% later if it feels wrong when I use it.
- **Hard, little-known work goes first.** Every task gets a "priority date": its deadline moved earlier by `difficulty − knowledge` days (0–4), using the topic's own rating if it has one. Tasks are worked on in priority-date order, but the *real* deadline still decides when work stops and how the pace is spread. So a hard course doesn't jump ahead of an exam that's a week earlier; it only wins among exams that are close together.
- **Review sessions.** The last 2 study days before each exam start with a review of the whole course (up to an hour, inside both daily limits). This needed a third kind of session (`{ kind: 'review', courseId }`), so the model, the validator, the session labels and the planner's helpers all had to learn about it. TypeScript's union type showed me every place that switched on `kind`.
- **Readiness uses the self-assessment:** a course rated hard and little known (difficulty at least 3 above knowledge) turns yellow when the exam is 14 days or less away, even if the plan fits on paper.
- **Each course page lists its sessions**: how many are done and missed, and the next 10 to come.

**Mistakes and decisions**
- Turning reviews on broke 12 store and page tests, because their tiny plans (one exam, two Tuesdays) suddenly had a review on every study day. Rewriting all of them would have hidden what they test (marking, pinning, the week grid). Instead the number of review days is an injection token (`REVIEW_DAYS`, 2 in the app); those three test files set it to 0, and reviews have their own tests in the planner and one in the store. The planner itself takes `reviewDays` as input for the same reason.
- My first version of the review loop was a one-liner with `slice(-(n ?? 0) || days.length)` that I couldn't explain without reading it three times. Rewrote it as a plain loop.
- Planned reviews are never saved as "kept": they're placed again on every run, in the same spot, so they can't be doubled after a re-plan. One marked done, missed or pinned is kept like any other session.

**Still open from the v1 list:** #5, today's sessions ignore the time of day. The app only knows the date, on purpose, so it stays testable. I'm leaving it.

## 2026-12-18 / 19: Focus timer, relax zone, and the grade calculator

I was away from my PC on these days, so this is written on Dec 20 and covers both.

**Focus timer (Dec 18).** The rules live in `focus/timer.ts` as pure functions of a state and "now" in milliseconds, so the tests just pass a time instead of waiting 25 minutes. Decisions:
- A finished round starts the break by itself, but after a break the next round waits for Start. Otherwise a long break would silently eat into the next round.
- The state stores the **end time**, not a countdown. A browser tab in the background gets its timers slowed down, so counting seconds would drift; with an end time it's always right, and phases that ended while the tab slept are caught up.
- 25/5 with a long break after 4 rounds, or 50/10. Changing the length starts over, which is simpler to explain than converting a half-finished round.
- The timer isn't saved: a reload resets it. Fine for now.

**Relax zone.** A `canActivate` guard (`relaxGuard`) lets you in only while a break is *running*. Paused doesn't count, or you could pause a break and stay in the zone all evening. The guard only checks on the way in, so the relax page also watches the timer and sends you back the moment the break ends. The tests move a fake clock (`CLOCK` token) instead of waiting.

**Grade calculator (Dec 19).** `grades/grades.ts`, pure, built on the scale and the GPA rules I checked on Nov 23:
- `percentToGrade` with tests at every boundary (59/60 … 95/96). Rounding is the default (89.5 is an A–) and truncating is a parameter, because I still haven't confirmed which one UACS uses.
- **"What do I need?"**: the average needed on the parts not graded yet for the letter you pick. It says when the letter is already certain or out of reach, and rounds the needed score *up* to a tenth so the shown number is always enough.
- GPA in both modes: the plain average my.uacs shows (default) and credit-weighted. For a target GPA it finds the lowest letter that, in every unfinished course, gets there. Floating point bit me here: 3.33 and 3.67 average to 3.4999…, so a target of 3.5 failed until I added a tiny tolerance.
- The scores are entered on each course's page (a Signal Form, 0–100 or empty), and there's a new Grades page for the overview. All test numbers are made up; none of my real grades are in the repo.

## 2026-12-20: Minesweeper, and feature freeze

**Minesweeper in the relax zone.** Same split as the planner and the timer: the rules are pure functions in `minesweeper.ts`, the board is a component.
- Mines are placed after the first click and never on it or next to it, so a game can't be lost on the first move. The randomness is a function passed in, so the tests put the mines exactly where they want.
- Opening an empty cell opens everything around it (flood fill). I used a queue instead of recursion; it's easier to follow and can't overflow the stack.
- Keyboard play was the part that needed thought. 64 buttons in the tab order would make Tab useless, so only one cell is tabbable (a "roving tabindex") and the arrow keys move between cells. Enter or Space opens, F flags. Every cell has a label like "Row 4, column 4, 1 mine around", because "1" or a flag symbol means nothing to a screen reader. On a phone there's a flag mode button, since there's no right-click.
- When the break ends, the relax page sends you back to the timer and the game goes with it. No extra code needed for that.

**Feature freeze.** Everything from the plan is in. Today I also:
- checked the new pages: none load anything asynchronously; Grades has an empty state, and the course page still says when grading isn't published;
- ran AXE on `/grades`, `/focus` and `/relax` (with the board) in the test suite, and checked them at 320px width: no sideways scrolling;
- looked for dead code: every export is used or is an injection token the tests replace;
- rewrote the README's AI usage section so it describes the whole project honestly, not only the first week.

`ng build` and all tests pass (446). From here until the 25th, it's my own polishing.

## 2026-12-22: A proper Minesweeper

My first own change after the freeze (nothing on the 21st). The Minesweeper from Dec 20 had one board and no score. I play on minesweeper.online, so I had the AI agent study what that site offers and rebuild mine with the same features, in Cramless's own look.

**What it has now**
- Beginner (9×9, 10 mines), intermediate (16×16, 40), expert (30×16, 99) and custom boards.
- **Score:** time to a thousandth of a second, 3BV (the fewest clicks that clear the board without chording), 3BV per second, and efficiency (3BV ÷ clicks). Records per level, win streaks, and the last 20 games.
- **No guessing:** boards that logic alone can finish. Those have records of their own, because they're easier to win.
- Chording, hints, continuing after a mine, playing the same board again, a replay with a slider, shortcuts, and options for cell size, number style and chording.

**How the hard part works.** `solver.ts` only uses what a player can see: the numbers and the mine count. It applies three rules until nothing new comes out (one number by itself, two numbers compared, mines left). A no-guessing board is made by trying random boards on the first click and keeping the first one the solver can finish. I expected to need a Web Worker for that, but measured first: a typical expert board takes about 25 ms, the slowest of 41 took 139 ms. Crowded custom boards may have no such layout, so it gives up after 1.5 seconds and says the board may need a guess. The hint button is the same solver.

**Decisions**
- A game with a hint, a "continue" or a board you've seen before doesn't count for the records. Very easy boards count as wins but not for best time or speed, with the same limits the site uses (3BV of 5, 30 and 100).
- The replay stores the moves, not the boards. The rules are pure functions, so the same moves on the same mines always give the same game.
- Records are checked when they're loaded, like all saved data, and "delete everything" clears them. They aren't in the backup file.
- Left out: accounts, online leaderboards and multiplayer need a server. Also no board editor and no copies of the site's skins.

**What went wrong**
- With chording set to "both buttons", the keyboard could stop working for one press after a mouse chord. A test found it.
- At 320px the options made the whole page scroll sideways, because of one long menu option. Only looking at it in the browser showed that.

**Checked:** 480 tests and the build pass. In the browser, three expert no-guessing games were won by only following hints, and AXE finds nothing in the light or dark theme.

**Later the same day: a game may outlast the break.** An expert board can take longer than 5 minutes, and losing it halfway felt unfair. When the break ends, a game that has begun stays open until I leave its board; starting a new one sends me back to the timer.

## 2026-12-22 (later): Fixes, and making it look like our school's sites

**Fixes and small features**
- Grades were lost to decimal errors: 72.49999999999999 is really 72.5 and should round up to a C.
- A mistyped year like 20277 passed the form, but the saved data couldn't be read on the next load. The form refuses it now.
- After marking a session, the planner could keep sessions that were no longer possible, for example after an exam. It has rules and tests for that now.
- New: undo for Done and Missed, calendar export (.ics), a grading parts editor, deleting courses, topics and projects, and your own focus and break times.

**The new look.** Cramless worked, but it looked like a black page with text and links on it. It's for my school, so it should feel like the sites we already use. I let the AI agent click through my.uacs and Moodle on my account and rebuild the look from that: a side menu, cards, UACS red, light and dark mode, and a new Timetable page. No UACS logo, and the footer says it's a student project.
- Each colour is written once with CSS `light-dark()`, so switching the theme only changes `color-scheme` on the page.
- Classes don't block study time. The planner still only uses the free time I enter, and the Timetable page says so.

## 2026-12-24: Moving sessions, daily puzzles, and a chart

**Moving a session.** The proposal promised that moving one session doesn't reshuffle the whole week. You can now drag a session to another day, or use its Move button, which also works by keyboard.
- It takes the first free time on the new day and is pinned there.
- If the day is full, as few sessions as possible make room, and the planner plans their work again. That work can come back as two half-hour sessions.
- A moved session needs a new id. With the old one, two sessions could end up with the same id, and the saved plan would be unreadable.
- The page used to jump to the message after every move. Only trying it in the browser showed that.

**Hours per course.** A chart on Today shows the hours done, planned, and without a place. The bars are plain HTML elements with a width in percent, so it needed no chart library. Missed sessions aren't counted, because their work is planned again and would count twice.

**Smaller things**
- The relax zone links to six daily puzzles. Their pictures were SVG files at first, but hover animation didn't work from files, so they're drawn inline.
- I didn't like the blue underlined links, so the ones that do something are buttons now. Course names stayed text with a small arrow, because a table full of buttons is hard to read.
- Clearer wording across the pages.

591 tests and the build pass. Not checked: dragging on a real phone.

## 2026-12-24 (later): Automatic checks, and a topic search

**Automatic checks.** GitHub now runs the build and all the tests on every push, on a clean machine, and the README shows the result. The first run passed. It doesn't stop a bad version from going live, because Vercel deploys by itself; it only tells me.

**Topic search.** Every topic has a Read button that finds Wikipedia articles about it and searches as you type. It's the first live data in Cramless.
- It waits until the typing pauses for 0.4 seconds, so a word is one request and not one per letter.
- If the text changes before the answer comes, the old request is cancelled. Otherwise a slow old answer could replace the new one.
- Wikipedia reports its own errors with status 200, so the check of the answer has to look for them too.

**What went wrong:** searching "Docker" gave a page that only lists what the word can mean. Those pages are left out now. A topic called "Lesson 1" still finds nothing useful, because the search is only as good as the title.

606 tests and the build pass.

## 2026-12-24 (evening): Why I'm building this, and explaining the planner

**What I want Cramless to be.** A website that might eventually become an app, for studying and managing your time, so you can be focused when it's exam season or when you just want to learn something.

Many of our classes are at odd hours, some late in the day and some right in the morning. On Wednesday they go from 16:00 to 20:00, and on Thursday they start at 9:00 and go until 13:30. That's a bit of a hassle if you live a little farther from the college. By the time you get home it might be 21:00, so you only have a little time to study before bed, and then you're up at 7:00 or 7:30. It can be exhausting, and some students have other things to do at home and can't prepare in time for the next lecture. I want Cramless to give you the best times to learn all of it.

**The hard part for me** was making it clear and easy to navigate: cleaning it up and merging all the courses together.

**Breaks.** Minesweeper is built in, and there are links to a couple of daily puzzles, because maybe you don't know a good one and I don't want you to go searching. You take a bit of a break, sharpen your mind, and think about something other than the courses.

**The README now explains the planner.** Before, you had to read the code or this whole log to see how it works. While writing it, a limit turned up: starting a hard course early can push out easier work that would have fit. In 5,000 random weeks, the ratings made the plan fit less work 18 times and more work 14 times. Work that doesn't fit is always reported, so the planner stays as it is this close to the deadline.

**Smaller things**
- Krillion is the seventh daily puzzle, and the game names no longer look like blue links.
- I tried dragging a session on my phone, and it works there.

606 tests and the build pass.

## 2026-12-24 (night): Clicking through the whole site

Clicking through the site in Chrome, with made-up data, turned up one real bug and a few small things.

**The bug:** after moving a session with the Move form, the form could stay open on a different session. A session's id is its date and time, so when another session took the free slot, Angular reused the same card with the form still open. The form now closes when a session is moved, and a test covers it.

**Smaller fixes**
- The hours chart left out topics marked as confident. They count as done now.
- Wikipedia summaries had empty brackets where the pronunciation used to be, like "Kubernetes ()". Those are removed.
- On a course page the exam date and project status are easier to read, and on Today the "At risk" reasons are always under the course name.

**Wrong input on purpose:** a score of 105, overlapping free time, half-filled forms and a broken backup file were all refused with a message saying what's wrong.

**The backup:** one was downloaded, everything was deleted, and restoring it brought back the same courses, projects, timetable, free time and plan.

**Not tested:** opening the calendar file in a real calendar app.

609 tests and the build pass.

## 2026-12-24 (night, later): Music on every page

The proposal had a music dock, so students don't have to leave the site and go looking for Spotify or YouTube Music. Every page now has a Music button. It opens a panel with four study playlists, and you can save your own Spotify, YouTube or YouTube Music links.

**Why there's no Spotify login.** A full player needs Spotify Premium, and Spotify limits a small app like this to 5 users. Cramless uses the official embedded players, which need no account or key. If you aren't signed in to Spotify in the browser, you only hear previews, and the panel says so.

**How it works**
- The player sits outside the router outlet, the part of the page that changes. That's why the music keeps playing when you open another page.
- Hiding the panel stops YouTube, because its rules don't allow a hidden player. Spotify keeps playing.
- Only the id is taken from a pasted link, and the player's address is built from that. Otherwise a link could put any website inside Cramless.

**What went wrong:** the YouTube choice was Lofi Girl's live radio at first, and the player said the video was unavailable. A live stream can end and come back under a new address, so it's a normal 6-hour video now. The tests had passed; only the browser showed it.

**Left out:** dragging and resizing the player, which the proposal also mentions.

**Not tested:** a real phone, where the music might stop when the screen locks.

644 tests and the build pass.

## 2026-12-24 (night, last): Searching for music inside Cramless

I tried the music player on my phone. It worked, but Spotify only played previews, and the music stopped when I locked the phone. You also had to go to Spotify or YouTube to copy a link, which is the opposite of what I wanted: everything inside the site.

**What changed**
- Spotify is gone. It only plays whole songs if you're signed in to it.
- You search YouTube by name, for songs or playlists, and play or save what you find.
- Closing the panel leaves a small player on the screen, because YouTube doesn't allow a hidden one.

**The first server code.** Searching YouTube needs a secret key, and anyone can read the code that runs in the browser. So one small function on Vercel does the search, and the key is stored in Vercel's settings. YouTube allows 100 searches a day for the whole site, so it only searches when you press Search, not while you type. Vercel also remembers each answer for a day.

**What went wrong:** all the tests passed, but the search crashed on the live site. Vercel read the function as an older kind of JavaScript module. A one-line package.json in the `api` folder fixed it.

**Left out:** playing while the phone is locked. YouTube's rules don't allow it.

**Not tested:** the new version on a real phone.

652 tests and the build pass.

## 2026-12-24 (night, after the music search): The music panel on my phone

I tried the new player on my phone, and it works. But when you first open the panel, it matches the background too much, and that could confuse someone. On a computer you could tell it apart, until you played a song and it took up the whole right side.

**The new look:** the panel had the same colour as the cards behind it. Now it has a header and an edge in the same red as the buttons, so it stands out but still fits the site. On a big screen it stops at a set height and scrolls inside.

**Checking the YouTube key:** it isn't in any of the 43 files the live site loads, in the search's answers, or in the code on GitHub. Anyone can still use the search itself, though, so someone could use up the 100 searches for a day.

**Not tested:** the new look on a real phone.

652 tests and the build pass.

## 2026-12-24 (night, after the new look): Moving and resizing the small player

The new look works on my phone and the colours are good. But the small player was a bit big there, and it always stayed in the same corner. Now you can drag it anywhere, or flick it to a side or a corner. Dragging and resizing were also in the proposal, and I had left them out at first.

**Why you can't hide it:** I wanted a minimize button, so the music could play in the background. YouTube's rules don't allow that, and the video has to be at least 200 × 200 pixels.

**What I changed after trying the first version**
- On my PC the player jumped to the corner and didn't slide. Animations are turned off in my Windows, and the code followed that setting. After a flick it now always slides, because the user makes that movement.
- On the phone the slide lagged, because the browser worked out the page's layout again for every step. Now it doesn't have to.
- A tap on "Move" sent the player to the next corner. I removed that, because a misclick would move it.
- On a computer you can resize it by its edges, like a window. On a phone there are plus and minus buttons.

**Not tested:** the smoother slide on a real phone.

674 tests and the build pass.

## 2026-12-24 (night, after moving and resizing): The small player on my phone

I tried the new version on my phone, which was the only thing left to test. The slide is smooth now, and everything works as intended.

## 2026-12-24 (night, after the phone test): Reviewing the whole project

I had Claude review the whole project before the deadline, and picked four of its findings to fix.

**Restoring a backup.** Choosing a file replaced all your data right away, even if you had picked the wrong one. If the browser's storage was full, the page still said "Restored", although nothing had been saved. Now it asks first, and shows an error when saving fails.

**What the backup was missing.** Saved music and your own timer times weren't in it. They are now, and older backup files still work. The Minesweeper records and options and the light or dark choice are still left out, and the Settings page says so.

**The README had two mistakes.** It said the backup had everything, and that no API keys are used, but the music search uses one. I also added a part about what changed from the proposal.

**Projects in trouble were hidden.** Today could say "No course is at risk" while a project had 34 hours that didn't fit, because that check only looks at topics and exams. Now Today lists those projects too, the Week page says which work doesn't fit, and a late project gets an "Overdue" badge. The planner didn't change, because it already reported the missing hours.

**What went wrong:** the Week list added up projects with the same name. Two projects called "Project", with 5 and 4 hours, were shown as one with 9. The tests passed, because none of them had two projects with the same name, and only trying it in the browser showed it. There's a test for it now.

**Not tested:** restoring a backup on a real phone.

692 tests and the build pass.

## 2026-12-24 (night, after the review): The backup on my phone

Restoring a backup was the one thing not tested on a real phone after the review. I tried it on mine, and the backup works.

## 2026-12-24 (night, after the backup test): Makeup exams in the GPA calculator

The target-GPA calculator only looked at unfinished courses, so it said 3 was out of reach. But old grades can change too: you can take a makeup exam without repeating the course, if the course is from the same season (fall or spring). Now it says which old courses to raise, and to which grade.

**How it chooses:** your old grade shows how hard the course was for you. Each extra step up counts as more work than the one before, so it suggests a few medium raises before one big one. Midterm scores count too, so it never asks for a grade that's no longer possible.

**Also fixed:** courses with a final grade were shown as "Needs attention". Now they're shown as finished.

**Not tested:** the new calculator on a real phone.

723 tests and the build pass.

## 2026-12-24 (night, after the makeup exams): The calculator on my phone

I tried the new GPA calculator on my phone, and it works. That was the one thing still not tested.

## 2026-12-24 (night, after the calculator test): The calendar file

I had missed one older test: opening the calendar file in a real calendar app. I tried it now, and it works.

## 2026-12-26: Splitting two long files

I asked the professor what could be better, and got back an AI-generated report on the project. Two things on its list mattered most to the professor: splitting the long files, and removing the last "any" type.

**The long files.** Most of `plan.ts` was one very long function. Now each step has its own file, and `buildPlan` only runs them in order. It went from 462 lines to 123. `parse-preset.ts` is split by the kind of data it checks, and went from 578 lines to 126.

**Checking that nothing changed.** Claude ran the old and new code on the same random data. All 24,000 plans and 24,144 data checks came out the same.

**The hidden "any".** Searching the code for "any" found nothing, because nobody had written it. TypeScript adds it by itself in some places, for example to the items of a list after `Array.isArray`. Claude asked the TypeScript compiler for the types instead, and found three. They're "unknown" now, so a value has to be checked before it's used.

**What I left out.** The report suggested making the plan twice, with and without the early start for hard courses, and keeping the one that fits more work. Claude tried it on 5,000 random weeks. It helped in 15 of them, by about an hour each, but in 5 the plan changed when it was made again. Sessions should stay where they are, so I left the planner alone. The countdown for every exam isn't built either, because the report said not to add anything new before the deadline.

723 tests and the build pass.

## 2026-12-26 (later): Small fixes for phones

I had Claude go through the links and buttons once more before the deadline. On desktop there was nothing to fix, but at phone width there were two small things.

**Topic buttons.** On a very narrow screen, "Edit" dropped to a new line without "Read". Now they stay together.

**The grades table.** You only saw the course and its credits, and the grades were hidden to the right. Now a line above the table says you can scroll it sideways.

**Not tested:** both fixes on a real phone.

723 tests and the build pass.

## 2026-12-26 (after the small fixes): Both fixes on my phone

I tried the topic buttons and the grades table on my phone, and both work.
