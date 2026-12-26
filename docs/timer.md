# Timer page — first draft

The `/timer` route, today a placeholder. This is the design, not the build.

Everything visual follows `docs/themes.md`: §6 (Timing), §10.1 (competition vocabulary),
§10.2 (tracked labels, readout formatting), §11 (motion). Where this file and themes.md
disagree, themes.md wins.

---

## 1. What the first draft is

A single-solve timer with scrambles, a session list and session averages. One page, no
account, no sync. It does not touch the scanner or the solver UI.

**In:** scramble, hold-to-start, running timer, stop, +2 / DNF, delete, session list,
best / ao5 / ao12, optional 15s inspection, local persistence.

**Out (say no now, build later):** multi-session management, charts, import/export,
stackmat, smart cubes, multi-phase splits, sharing.

---

## 2. Vocabulary and formats

Fixed by themes.md §10.1 — use these words exactly, in labels and in code.

| Term | Meaning |
|---|---|
| Scramble | The moves to apply before solving |
| Inspection | The 15s look before the solve (optional, off by default) |
| Solve | One recorded attempt |
| +2 | Two-second penalty added to the recorded time |
| DNF | Did not finish; the attempt counts but has no time |
| PB | Best single in the session |
| ao5 / ao12 | Average of 5 / 12, WCA rules (§7) |

Readouts are always `tabular-nums`:

```
running     8.42          one decimal while running, so digits do not jitter
stopped     8.42          two decimals once recorded
over a min  1:08.42
with +2     10.42+        the + is part of the readout, not a separate badge
DNF         DNF
average     ao5 · 11.37
```

Labels above readouts are the §10.2 style: `SCRAMBLE`, `ELAPSED`, `AO5`, `BEST` —
small, uppercase, `letter-spacing: 0.08em`, `--c-muted`.

---

## 3. One state machine, two input adapters

The single most important decision here: **mobile and desktop share one state machine.**
Only the adapter that feeds it differs. Nothing is reachable on one and not the other.

```
                  ┌──────────────────────────────────────────┐
                  v                                          │
   idle ──press──> holding ──(held ≥ 350ms)──> ready ──release──> running
     ^                │                                          │
     │            release (too soon, < 350ms)                     │
     │                │                                       press
     │                v                                          v
     └──────────── idle                                       stopped
                                                                 │
                              record solve, draw next scramble ──┘
```

With inspection on, one state is inserted: `idle → inspecting → holding → ready → running`.
Inspection starts on the *first* press-release and the timer only arms on the *next* hold.

| State | Digits show | Screen says |
|---|---|---|
| `idle` | last time, or `0.00` | scramble + `HOLD TO START` |
| `holding` | `0.00`, dimmed | — |
| `ready` | `0.00` in `--c-accent` | — |
| `inspecting` | `15 … 1` counting down | `INSPECTION` |
| `running` | live, one decimal, `--c-accent` | nothing else; the rest steps back |
| `stopped` | final time, `--c-ink` | result row + penalty buttons |

### Input adapters

| Intent | Desktop | Mobile |
|---|---|---|
| Press | `keydown` Space | `pointerdown` on the pad |
| Release | `keyup` Space | `pointerup` / `pointercancel` |
| Stop | **any** `keydown` | `pointerdown` anywhere on the pad |
| New scramble | `N`, or the button | the button |
| +2 / DNF | `2` / `D`, or the buttons | the buttons |

Every keyboard shortcut has a visible control. The keyboard is a shortcut, never the only
way — that is the rule that keeps the two platforms honest.

---

## 4. Guards — where timers usually go wrong

These are the "no illogic" list. Each is a real failure, not a hypothetical.

**Input**

1. **Space scrolls the page.** `preventDefault()` on Space while the pad owns the key.
2. **Space activates a focused button.** If `document.activeElement` is a button, input,
   textarea or `contenteditable`, the key adapter ignores the event entirely.
3. **The stop press becomes the next start.** After `stopped`, require a full release and a
   250ms cooldown before a press is accepted again. Otherwise one long thumb press stops
   and immediately re-arms.
4. **Key repeat.** Holding Space fires `keydown` repeatedly; ignore events with `e.repeat`.
5. **Release outside the pad.** Listen for `pointerup` on the window, not the element, and
   use `setPointerCapture` — a finger that slides off the pad must still start the timer.
6. **Two fingers.** Track the first `pointerId` only; ignore the rest until it ends.

**Mobile browser behaviour**

7. **Double-tap zoom** adds a 300ms delay → `touch-action: manipulation` on the pad.
8. **Long-press** opens the callout / magnifier / text selection on iOS →
   `user-select: none` and `-webkit-touch-callout: none` on the pad.
9. **Pull-to-refresh** fires on a downward swipe → `overscroll-behavior: contain` on the
   page while timing.
10. **The pad swallows scrolling.** The same trap the home page hit with the cube canvas
    (see `home.component.scss`): a full-bleed element that eats gestures leaves the user
    unable to scroll. Section 8 handles this by not making the page scroll at all.
11. **The screen sleeps mid-solve.** Request a `navigator.wakeLock` on entering `ready`,
    release it on `stopped`. Wrap in a try/catch — it is unsupported in some browsers and
    rejects when the tab is hidden.

**Timekeeping**

12. **Never accumulate.** Store `startedAt` / `stoppedAt` from `performance.now()` and
    subtract. Do not add deltas per frame; that drifts.
13. **Backgrounded tabs.** rAF stops when the tab is hidden, so the *display* freezes but the
    elapsed time is still correct on return, because it is computed from timestamps.
14. **Display cadence.** Repaint from the existing `shared/frame-loop.ts`, not a new rAF
    loop or `setInterval`.

**Data**

15. **Penalties apply to the last solve only**, and only while it is the last one. Editing
    older solves is out of scope for the first draft.
16. **Corrupt or oversized storage.** Reading `localStorage` is wrapped: a parse failure
    starts an empty session rather than breaking the page. Writing is wrapped for
    `QuotaExceededError`.

---

## 5. Inspection

Off by default; a toggle on the page, remembered. WCA rules:

- 15 seconds, counting down from the first press-release.
- Spoken-style callouts at **8s** and **12s** — shown as text, not sound. themes.md §7
  rules out sound-style flourishes.
- Past 15s → the solve records **+2**.
- Past 17s → the solve records **DNF**.
- The penalty is decided at the moment the timer starts and shown immediately in `stopped`.

---

## 6. Scrambles

Random-state, the WCA standard, not random moves. `core/solver/vendor/cubejs` already does
both halves:

```ts
const scramble = Cube.inverse(Cube.random().solve());
```

Three constraints that force the design:

1. `Cube.initSolver()` takes **seconds**. It must not run on the main thread.
2. It must not run on the existing Kociemba worker pool — that pool is solve-shaped and
   terminates its workers when a solve finishes.
3. The user must never wait for a scramble between solves.

So: a dedicated `scramble.worker.ts`, started when the page loads, that calls `initSolver()`
once and then keeps a **queue of 3 ready scrambles**. The page takes one, the worker tops the
queue back up while the user is solving. Until the first one arrives the page shows
`PREPARING SCRAMBLES` and the pad stays in `idle` but refuses to arm.

The scramble on screen changes **only** after a solve is recorded or `New scramble` is
pressed — never while a solve is in progress, and never as a side effect of stopping.

---

## 7. Results and averages

A solve is `{ id, startedAt, ms, penalty: 'none' | '+2' | 'dnf', scramble }`.
The displayed time is `ms + (penalty === '+2' ? 2000 : 0)`, or `DNF`.

**ao5 / ao12 (WCA):** drop the best and the worst, take the mean of the rest.
Needs 5 / 12 solves; below that show `—`.

DNF handling, which is the part people get wrong:

- A single DNF is the worst value and is the one dropped → the average still computes.
- **Two or more** DNFs in the window → the average is `DNF`.
- A `+2` is just a larger time; it has no special rule.

Shown in the stats row: `BEST`, `AO5`, `AO12`, `SOLVES` (count).

**PB** is the best single in the current session. On beating it, themes.md §10.1 allows
exactly one restrained moment: the digits light to `--c-accent` and a small `PB` label
appears. Nothing else.

---

## 8. Layout

### Desktop (≥ 861px)

```
┌──────────────────────────────────────────────────────┐
│ SCRAMBLE                                             │
│ R U R' F2 D' L2 B ...                   [New]        │
├───────────────────────────────┬──────────────────────┤
│                               │ BEST    8.91         │
│                               │ AO5    11.37         │
│            8.42               │ AO12   12.04         │
│                               │ SOLVES   17          │
│                               ├──────────────────────┤
│         HOLD TO START         │ 17  11.02            │
│                               │ 16  12.88+           │
│                               │ 15  DNF              │
└───────────────────────────────┴──────────────────────┘
```

The timer column is the pad. The solve list scrolls inside its own column.

### Mobile (≤ 860px)

```
┌──────────────────┐
│ SCRAMBLE   [New] │   fixed
│ R U R' F2 D' ... │
├──────────────────┤
│                  │
│       8.42       │   the pad: the whole middle,
│                  │   sized to the leftover viewport
│  HOLD TO START   │
├──────────────────┤
│ BEST 8.91 · AO5 … │   fixed, one line, tappable
└──────────────────┘
     solve list: a sheet, opened from the stats line
```

**The mobile scroll rule.** The timer page does not scroll. The hero area is
`100dvh - var(--header-h)`, split into three fixed bands, and the solve list lives in a
sheet with its own scroll container. This is deliberate: a gesture-eating pad and a
scrolling page cannot share a screen, as the home page cube already proved.

Consequences to honour:

- `100dvh`, not `100vh` — mobile browser chrome shrinks the viewport.
- In landscape, the pad can fall under ~200px tall. Below that, drop `HOLD TO START` and
  shrink the digits rather than letting anything overflow.
- The footer is not rendered on this page; it would be unreachable anyway.

---

## 9. Visual spec

Straight from themes.md §6 and §10:

- Digits: `--font-display`, `tabular-nums`, `clamp(4rem, 18vw, 11rem)`.
- `--c-ink` at rest, `--c-accent` while running. In `ready`, accent as well — that is the
  one readable signal that a release will start the clock.
- While `running`, everything but the digits drops to `--c-muted` or hides: scramble,
  stats, buttons, header. This is themes.md's "the rest of the screen steps back".
- Stopping: one short freeze on the digits, no bounce, no scale.
- Background `--c-main-1`, no glow. The timer page is a plain page, like Scan.
- At most one accent spot on screen at a time (§7 do-not list).

---

## 10. Accessibility

- The pad is a real `<button>` with an accessible name that tracks the state
  (`Hold to start`, `Stop`), so it is reachable by keyboard and announced correctly.
- The live digits are **not** a live region — 60 updates a second would flood a screen
  reader. `aria-live="off"` while running; the result row is `aria-live="polite"` and
  announces once: `11.02. Personal best.`
- Every shortcut has a visible control (§3).
- `prefers-reduced-motion`: the freeze and the PB light become instant state changes. The
  app already has this pattern as `.is-static` on the home page.
- Contrast: accent on main-1 is already cleared in themes.md §3.

---

## 11. Proposed files

```
src/app/features/timer/
  timer.component.ts|html|scss     page, layout, adapters
  timer-pad.component.ts           the press surface + its guards
  solve-list.component.ts          list + sheet on mobile
core/timer/
  timer-machine.ts                 the state machine, no DOM — unit tested
  timer-machine.spec.ts
  solve.ts                         Solve type, penalties, formatting
  averages.ts                      ao5 / ao12 incl. DNF rules
  averages.spec.ts
  scramble.worker.ts               initSolver once, keep a queue of 3
  scramble.service.ts
  solve-store.ts                   localStorage, guarded read/write
```

`timer-machine.ts` holds every transition and guard from §3 and §4 as a pure function, with
no DOM and no timers inside it. That is what makes "mobile and web behave the same"
testable rather than hoped for: both adapters call the same `press()` / `release()`.

Routing: replace the `/timer` placeholder in `app.routes.ts` with a `loadComponent`, keeping
the existing title `Timer · VeryCube`.

---

## 12. Open questions

1. **Inspection default** — off is the right default for a casual site, but if the audience
   is competition-minded, on is friendlier. Currently specified: off.
2. **Session scope** — one rolling session kept forever, or cleared per visit? Specified:
   kept in `localStorage`, with a visible `Clear session`.
3. **Does the timer page keep the header?** Specified: yes, but dimmed while running.
   Hiding it entirely reads cleaner but strands the user mid-session.
