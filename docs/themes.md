# Themes

> The single visual source of truth for all UI, motion and Three.js scenes. Change this file first, then the code.
> Status: **v2 — color, typography, Home highlight neon.** Motion, text-animation rules and spacing are still open (see §10).

---

## 1. Mood

**Competition first, with a touch of tech.** The site should feel like the stage of a speedcubing contest: a timer, a result, a personal best, a scramble to beat. Tech is a light seasoning (precise readouts, hairlines, numbered sections), never a sci-fi costume.

Deep indigo-to-magenta night. Soft, quiet, with depth. The cube is the most vivid thing on screen; the interface only holds it up.

Three checks for "does this feel right":

1. Large areas are low-contrast tonal layers, not high-contrast gradients.
2. The brightest things on a screen are the cube and one or two accent spots.
3. It looks neither like a template nor like default AI output.

---

## 2. Color tokens

### 2.1 Core colors (dark; surfaces and large shapes only)

| Token | Value | Role |
|---|---|---|
| `--c-main-1` | `#030637` · rgb(3, 6, 55) | Page background, shared by every page |
| `--c-main-2` | `#3C0753` · rgb(60, 7, 83) | First raised layer: cards, panels, section backgrounds |
| `--c-main-3` | `#720455` · rgb(114, 4, 85) | Large shapes, glows (blobs), pinned-section backgrounds |
| `--c-main-4` | `#910A67` · rgb(145, 10, 103) | Brightest core color: hero glow, selected-state fill, progress bars |

### 2.2 Light colors (text and small elements)

| Token | Value | Role |
|---|---|---|
| `--c-ink` | `#F3ECF7` | Primary text. A warm, pink-tinted white; never pure `#fff` |
| `--c-muted` | `#B9A9C9` | Secondary text, captions, placeholders |
| `--c-accent` | `#F08AC8` | Bright accent: primary button, links, hover, focus ring, running timer digits |

### 2.3 Derived (opacity of the colors above; no new hues)

| Token | Definition | Use |
|---|---|---|
| `--c-line` | `--c-ink` @ 10% | Dividers, card borders |
| `--c-line-strong` | `--c-ink` @ 22% | Border on hover / focus |
| `--c-veil` | `--c-main-1` @ 60% | Overlay scrim |

### 2.4 CSS variables

```css
:root {
  --c-main-1: #030637;
  --c-main-2: #3c0753;
  --c-main-3: #720455;
  --c-main-4: #910a67;

  --c-ink: #f3ecf7;
  --c-muted: #b9a9c9;
  --c-accent: #f08ac8;

  --c-line: rgb(243 236 247 / 0.10);
  --c-line-strong: rgb(243 236 247 / 0.22);
  --c-veil: rgb(3 6 55 / 0.60);
}
```

When Three.js or GSAP needs a color, read it from these variables (`getComputedStyle(document.documentElement).getPropertyValue('--c-main-1')`). Do not keep a second copy of the values in TypeScript.

### 2.5 Neon cube colors

The six sticker colors, used **only on cube stickers** (never for UI chrome). Same face scheme as the editor (`src/app/shared/colors.ts`: yellow top, white bottom, green front, blue back, orange right, red left), in neon.

| Token | Value | Face |
|---|---|---|
| `--cube-yellow` | `#FFE14D` | U |
| `--cube-white` | `#F3ECF7` | D (same as `--c-ink`) |
| `--cube-green` | `#2BFF9A` | F |
| `--cube-blue` | `#3D7BFF` | B |
| `--cube-orange` | `#FF8A1F` | R |
| `--cube-red` | `#FF3B5C` | L |

The editor, solver and scan pages keep their own flat, accurate colors until they are themed; any change to these six must stay clearly distinguishable from each other.

---

## 3. Contrast (computed, WCAG 2.x)

Body text needs ≥ 4.5:1. Large text (≥ 24px, or ≥ 19px bold) and graphical elements need ≥ 3:1.

| Foreground \ Background | main-1 | main-2 | main-3 | main-4 |
|---|---|---|---|---|
| `--c-ink` | 16.73 | 13.47 | 9.74 | 7.43 |
| `--c-muted` | 8.83 | 7.11 | 5.14 | **3.92 ✗** |
| `--c-accent` | 8.46 | 6.81 | 4.92 | **3.76 ✗** |

Rules:

- On `main-4`, **small text must use `--c-ink`**. `--c-muted` and `--c-accent` on main-4 are for large text or graphics only.
- Core colors never serve as text colors against each other. main-4 on main-1 is only 2.25:1, so it is for fills and glows, not for text or thin icons.
- Primary button: `--c-accent` fill with `--c-main-1` text (8.46:1).

---

## 4. Roles and layering

```
main-1  page background
  └─ main-2  cards / panels / sections (one step raised)
       └─ main-3  large shapes / glows / pinned backgrounds
            └─ main-4  brightest core shape / selected / progress
accent and ink always sit on top, for text and small elements only.
```

- Layers are separated by tonal steps and a thin `--c-line` border, not by stacked shadows.
- Glows (blobs): main-3 / main-4, large blur radius, low opacity (≤ 40% suggested), with a fine grain overlay.
- Scroll-driven color: the page background is scrubbed by ScrollTrigger from main-1 → main-2 → main-3 → main-4, one step per feature section. Do not add a separate gradient inside each block.

---

## 5. Protecting the cube colors (hard rule)

The UI already contains the six cube colors: white, yellow, red, orange, blue, green.

- 3D cube stickers keep their standard colors. They do **not** follow the theme and get no tint or filter.
- Scan page: no color overlay on the camera feed. The viewfinder uses only thin `--c-ink` lines. Recognition depends on true colors.
- Neither the accent nor the core colors may sit in the red, orange, yellow, green or blue hue ranges, so they are never confused with stickers.
- Status (success / failure / hint) **must not rely on color alone**: always pair it with an icon, text or shape.
- Keep the area around the cube restrained: only main-1 / main-2 and a little main-4 glow, so the stickers are the brightest thing.
- **Home hero cube:** a neon-sticker cube (§2.5) that plays one sequence every time the page opens. It appears scrambled (so the three visible sides show all six colors) with every sticker lit. 2 s later it solves itself by undoing a fixed 17-move scramble (Precise register: about 0.17 s per quarter turn, 0.24 s per half turn). Once solved, the lights go out two or three stickers at a time, top to bottom, using the same flicker as the neon word (§9). After that it rests as dim lamps (next sentence). Body `--c-main-1`, lit by `--c-accent` (rim) and `--c-main-4` (key). Resting state: stickers are dim lamps. Unlit they are at about 40% brightness with almost no emission. Every second or so one camera-facing sticker lights up, using the same flicker as the neon word (§9), stays on for about 1.8 s, then fades out over 1 s; two or three are lit at once. A lit sticker is a lit surface plus a soft additive halo; lighting variation across stickers must stay visible, so do not push emissive so high that faces go flat. **Click:** a short click (under 6 px of movement, under 0.5 s) on a sticker lights that one sticker only, with the same flicker, hold and fade as the idle lamps; the background glow follows it. A click on a cube body, on a sticker that is already going out, or while the opening sequence still runs does nothing. A drag is never a click. `prefers-reduced-motion`: the cube is shown already solved with every sticker steadily half-lit; nothing animates. It is decoration, never used for color input or recognition. Dragging moves the camera inside a limited range (no zoom, no pan, no auto-rotation); the cube is never turned as a whole, only its layers turn during the opening solve.

---

## 6. Color per feature

| Feature | Treatment |
|---|---|
| **Scan** | The plainest page. main-1 background, no decorative glows; only the viewfinder and necessary hints |
| **Calculate solution** | The cube is the hero. Surrounded by main-2 surfaces and a touch of main-4 glow. The current move is highlighted with `--c-accent` |
| **Timing** | Large monospaced digits. `--c-ink` at rest, `--c-accent` while running. Everything else steps back |
| **Tutorial** | The scroll-story stage (pin / horizontal scroll / scrub). Scroll-driven background color lives here |
| **AI features** | No sparkles plus rainbow gradient. One small fixed marker in `--c-accent`; the rest stays plain |

---

## 7. Do-not list (color)

- Gradient text and glowing text strokes.
- Neon glow on anything other than the Home highlight word (§9). That is the only exception.
- Indigo → magenta **linear gradients** filling buttons, cards or headings.
- Pure black `#000` and pure white `#fff`.
- More than one or two `--c-accent` spots on a single screen.
- Hard-coded color values in TypeScript or Three.js that bypass the tokens.
- New hues outside the tokens, including error-red and success-green icon colors. If one is needed, change this file first.
- Sci-fi decoration beyond the four tech details in §10.2: circuit patterns, star-field or sparkle particles, data rain, scanline effects, HUD clutter. The only floating lights allowed are the soft out-of-focus dots of §14.
- Confetti, fireworks, screen shake or sound-style flourishes for results.
- Marketing filler in copy ("seamlessly", "unlock", "supercharge") and exclamation marks.

---

## 8. Typography

Two typefaces. No third one.

| Role | Font | Notes |
|---|---|---|
| Home highlight word | **Khand** | Condensed display face. Used **only** for the highlight word on the Home page (see §9). Uppercase, `letter-spacing: 0.04em`, weight 500 |
| Headings (all other) | **Array** Regular | Large size, `letter-spacing: -0.02em`. Array only ships Regular, so hierarchy comes from **size and color**, never from weight. Set `font-synthesis: none` globally so browsers never fake a bold or italic |
| Body, buttons, labels | **Array** Regular | |
| Timer digits | **Array** with `font-variant-numeric: tabular-nums` | Digits must not shift sideways while counting. If Array lacks tabular figures, switch to a monospaced face and record it here |
| Chinese (all roles) | **Noto Sans SC** | Khand and Array have no CJK glyphs. Weights 400 (body), 500 (headings, to sit close to Array Regular), 700 (highlight word only) |

Why this split: Khand is condensed, so it only reads as a highlight when it is rare. Using one family for headings and body keeps the page clean and unlike a template.

Sources and licensing:

- Khand: Google Fonts (OFL). Self-host.
- Array: Fontshare. Self-host the downloaded files. Only the Regular weight is used; there is no bold anywhere in the English UI.
- Noto Sans SC: Google Fonts (OFL). Subset it; the full CJK font is large.

### 8.0 Array is a dot-matrix face

Array renders as a dot-grid (LED scoreboard) typeface, not a plain sans. That suits headings, small labels and the timer digits (it reads as a contest scoreboard and gives the "touch of tech"), but long body paragraphs and small sizes lose legibility. Until a decision is made, keep Array to short text (headings, labels, one-line captions). Open question in §13: which face sets paragraphs of body copy.

### 8.1 Tokens

```css
:root {
  --font-display: "Khand", "Array", sans-serif;
  --font-body: "Array", "Noto Sans SC", system-ui, sans-serif;
}
```

Mixed Latin/Chinese text relies on per-glyph fallback in `--font-body`; do not wrap Latin runs in separate spans.

### 8.2 Language rules

Language is switched by `<html lang>` and styled with `:lang()`. No per-component language checks.

| | English (decided) | Chinese (supported; values provisional) |
|---|---|---|
| Body / headings font | Array | Noto Sans SC |
| Highlight word | Khand + neon (§9) | **Never Khand.** Noto Sans SC 700 + the same three-layer glow with the far halo halved (§9.4) |
| Letter-spacing | Headings `-0.02em` | `0` everywhere |
| Body line-height | 1.5 | 1.7 |
| Uppercase | Allowed for small labels and the highlight word | Not applicable |
| Italic | Allowed sparingly | Never (browsers fake it) |
| Weights | Regular only | 400 body, 500 headings, 700 highlight |
| Text split for animation | By word, or by line mask | By character, or by line mask. Never by word |

```css
:lang(zh) { line-height: 1.7; letter-spacing: 0; font-style: normal; }
```

Traditional Chinese is not supported yet. If added, it needs Noto Sans TC and its own review.

---

## 9. Highlight neon (Home page only)

The one place glow text is allowed. It exists to make a single word feel like a lit tube, not to decorate text.

The flicker itself (the quick on-off shape of §9.3) is reused outside this word in exactly two places: the stickers of the hero cube (§5) and the Intermediate level card (§14b). The Pro card has its own failing-lamp version (§14b). No other element may flicker.

### 9.1 Layers (existing tokens only, no new hues)

| Layer | Color | Role |
|---|---|---|
| Core | `--c-ink` | Real neon tubes are near-white at the center, not saturated |
| Near halo | `--c-accent`, small radius | The bright edge around the tube |
| Far halo | `--c-main-4`, large radius, low opacity | Light spilled onto the background. This is the "soft" part |

### 9.2 Rules

1. Home page highlight word only. **At most one neon word per screen.**
2. Khand, uppercase, weight 500 (glow thickens strokes, so start thin).
3. **Ignites on reveal, then re-flickers every 7 seconds.** One flicker is about 0.5 s of irregular on-off, and between flickers the word stays steady. No breathing or pulsing glow, no hover flicker, and no other period or extra flickers.
4. On scroll the glow may fade out as the word leaves; the word itself does not move.
5. No gradient fill, no stroke.
6. Do not animate `text-shadow` (expensive repaints). Put the glow on a pseudo-element and animate only its `opacity`.
7. `prefers-reduced-motion`: show the steady glow, no flicker.

### 9.3 Reference implementation

```css
.neon {
  position: relative;
  font-family: var(--font-display);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--c-ink);
  text-shadow: 0 0 2px var(--c-ink);
  --glow: 1; /* GSAP animates this number */
}
.neon::after {
  content: attr(data-text); /* markup: <span class="neon" data-text="WORD">WORD</span> */
  position: absolute; inset: 0;
  z-index: -1;
  color: var(--c-accent);
  opacity: var(--glow);
  text-shadow:
    0 0 8px var(--c-accent),
    0 0 28px rgb(240 138 200 / 0.55),
    0 0 70px var(--c-main-4);
}
```

Ignition: GSAP tweens `--glow` through roughly `0 → .8 → .1 → 1 → .3 → 1` over ~0.5 s with stepped (non-smooth) easing, ending at `1`. After the first ignition a paused, infinitely repeating timeline plays the same steps once per 7 s (`NEON_PERIOD` in `home.component.ts`): a steady hold of 7 s minus the flicker length, then the flicker. `prefers-reduced-motion`: no loop.

### 9.4 Chinese variant

Same structure on Noto Sans SC 700. Halve the far-halo radius (about `35px`) and lower its opacity: dense CJK strokes turn muddy under a heavy glow.

---

## 10. Competition and tech language

Principle: **soft atmosphere, crisp interaction.** Color, glow, backgrounds and scrolling stay soft. Anything that happens at "contest moments" (timer, numbers, buttons, step changes) is fast, exact and quiet.

### 10.1 Competition: context and ritual

- **Vocabulary** follows speedcubing: Scramble, Inspection, Solve, PB (personal best), ao5 / ao12 (averages), DNF, +2. Use these terms as-is in labels and headings; do not invent synonyms.
- **The timer is the protagonist.** Large digits, `tabular-nums`, `--c-ink` at rest, `--c-accent` while running. The rest of the screen steps back while it runs.
- **Stopping the timer** gives the digits one short freeze (a held beat, no bounce). Nothing else moves.
- **Breaking a PB** gets one restrained moment: digits light to `--c-accent` and a small `PB` label appears. No confetti, no fireworks, no screen shake.
- **Sections are numbered** like a schedule: `01 / 05`. The number is small, `--c-muted`.
- **Copy tone:** short sentences, concrete verbs, no filler. Say "Scramble. Scan. Solve." not "Seamlessly unlock your cubing potential." No exclamation marks.

### 10.2 Tech: four details only

1. **Hairlines and grid.** 1px lines in `--c-line` / `--c-line-strong`.
2. **Corner brackets** on the scan viewfinder (thin `--c-ink` lines; no color overlay on the camera feed, see §5).
3. **Small uppercase labels with tracking**, e.g. `SCRAMBLE`, `ELAPSED`, `MOVES`. Array Regular, small size, `letter-spacing: 0.08em`, `--c-muted`. English only; Chinese labels are not uppercased or tracked.
4. **Readout formatting** for data: `00:08.42`, `ao12 · 11.37`, always `tabular-nums`.

Anything beyond these four is out.

---

## 11. Motion registers

Two registers. Every animation belongs to exactly one.

| Register | Used for | Feel | Duration |
|---|---|---|---|
| **Atmosphere** | Parallax, scroll-driven background color, glows (blobs), heading reveals, pin / horizontal-scroll sections, the neon ignition (§9) | Slow, long ease-out, soft landings | 0.8 – 1.4 s |
| **Precise** | Timer, number changes, button feedback, step highlight in the solution, toggles, menus | Fast, exact, no overshoot, no bounce | 0.12 – 0.3 s |

Rules:

- Scrubbed (scroll-linked) motion belongs to Atmosphere and follows the scroll with light smoothing only (Lenis); it never lags behind by more than a moment.
- Precise motion never uses elastic, back or bounce easings.
- The timer's digits are never animated between values; they change instantly. Only the freeze on stop and the color change are animated.
- `prefers-reduced-motion`: Atmosphere motion becomes static or a short fade; Precise motion stays (it is functional feedback) but loses any transform.

### 11.1 Easing curves

| Name | `cubic-bezier` | Register | Use |
|---|---|---|---|
| `enter` | `0.22, 1, 0.36, 1` | Atmosphere | Anything appearing: heading reveals, glows, the cube's entrance |
| `exit` | `0.7, 0, 0.84, 0` | Atmosphere | Anything leaving; shorter than the matching enter |
| `precise` | `0.2, 0, 0, 1` | Precise | Buttons, step highlight, state changes |

- Scrubbed (scroll-linked) tweens use `ease: 'none'`. Smoothness comes from Lenis and ScrollTrigger's `scrub` value, never from a curve.
- Never elastic, back or bounce.
- Defined once in `src/app/shared/motion.ts` (GSAP names `enter` / `exit` / `precise`) and in `src/styles.scss` (`--ease-enter` / `--ease-exit` / `--ease-precise`). Keep them identical.

Stagger tiers are not defined yet (see §13).

---

## 12. Header and navigation

One header for every page, rendered once by `App` (`src/app/shared/header/`).

- **Content:** the logo (`public/verycube-logo.svg`, the smiling pink/purple cube, shown as an image, decorative, height `--header-h` minus 1.4rem) and the wordmark `VeryCube` on the left (Array Regular), both one link home; four links on the right: `01 Home`, `02 Timer`, `03 Solution`, `04 Tutorial`. Order and numbers are fixed; the numbers follow the schedule convention of §10.1.
- **Look:** height `--header-h` (4rem), background `--c-main-1` mixed 65% with `--c-main-2` (`color-mix(in srgb, var(--c-main-1) 65%, var(--c-main-2))`, the same as the footer, so the two frame the page), 1px `--c-line` bottom border, sticky at the top. No blur, shadow or gradient. It is a flat bar that disappears into the dark pages.
- **Links:** small uppercase labels with tracking (§10.2), `--c-muted` at rest, `--c-ink` on hover, and `--cube-yellow` when active. Hover adds a 1px `--c-ink` underline and the active link a 1px `--cube-yellow` underline, both growing from the left (Precise register: 0.22 s, `--ease-precise`). The accent color is not used for hover or active; it is reserved for the focus ring (1px `--c-accent`).
- **Active tab is yellow (exception to §5).** The link of the current page uses `--cube-yellow` (#ffe14d, about 14:1 on `--c-main-1`) for its label, its number (70%) and its underline. §5 says UI colors must stay out of the sticker hues; this is a deliberate exception chosen by the owner, kept to this one small label in the header, which is never next to the scan viewfinder or the cube. The yellow must not spread to other UI.
- **Active page** is marked with `aria-current="page"` as well as the underline.
- **Language button (look only for now):** the last item on the right, a small neutral outline button with the current language's flag, its name and a chevron. Pressing it opens a list on the header's purple with each language's flag and name (written in that language); the current one is filled with `--c-main-4`. At 1024px and below the button shows the flag and chevron only. The list comes from `src/app/shared/language-switcher/languages.json`; flags are SVG files in `public/flags/` (flag emoji do not show on Windows). Picking a language changes the button only: nothing is translated or remembered yet.
- **Small screens (≤ 640px):** the schedule numbers are hidden and the labels shrink; nothing collapses into a menu while there are four links.
- **Pages pad below it:** every page uses `min-height: calc(100dvh - var(--header-h))`.
- **Routes:** `/` Home, `/timer`, `/solution` (the cube editor: scan, edit, calculate), `/tutorial`. `/editor` redirects to `/solution`. Timer and Tutorial are placeholder pages until they are built.

---

## 14a. Home call-to-action buttons

Two buttons sit under the slogan, with the copy block raised so the cube and the buttons share the vertical middle.

| Button | Label | Goes to | Style |
|---|---|---|---|
| Primary | Scan your cube | `/solution` | `--c-accent` fill, `--c-main-1` text (8.46:1), no glow |
| Secondary | Start timing | `/timer` | transparent, 1 px `--c-line-strong` border, `--c-ink` text; border goes to `--c-ink` on hover |

- 3 rem high, 0.6 rem radius, Array uppercase 0.95 rem with 0.06 em tracking. Hover and press use the Precise register (0.2 s, `--ease-precise`); press scales to 0.97. Focus ring: 1 px `--c-accent`, 4 px offset.
- On a phone (860 px and below) the buttons are centered, one per row, and the same width (up to 18 rem, never wider than the screen).
- Neon stays reserved for the highlight word (§9): the buttons never glow.
- Entrance: they fade up 14 px over 1 s, starting as the slogan lines finish revealing. With `prefers-reduced-motion` they are simply there.

---

## 14b. Home "What's your level?" section

Under the hero (`LevelsComponent`). Title "What's your level?", subtitle "Pick one, and we'll guide you down the right path.", then three cards in a row (one column at 860 px and below).

| Card | Description | Goes to | Look |
|---|---|---|---|
| Beginner (Level 01) | Can't solve the cube yet | `/tutorial` | 1 meter bar, hairline border, flat dark fill, outline button |
| Intermediate (Level 02) | Can solve it, want to get faster | `/timer` | 2 bars, `--c-accent` 38% border, `--c-main-3` fill, soft glow, outline button |
| Pro (Level 03) | Chasing the fewest moves and optimal solutions | `/solution` | 3 bars, accent-to-`--c-main-4` gradient border, deepest fill, strongest glow, diagonal hatching at the top, accent-filled button |

- Difficulty is never shown by color alone: the 3-bar meter and "Level 0N" label carry it too (§5).
- No neon text glow here (§9): intensity comes from border, fill and box-shadow only.
- **Alive cards (only while on screen; off screen they are paused or stopped; none of this exists under reduced motion):**
  - **Intermediate flickers every 4 s.** Its accent glow layer (resting at 50%) goes through the neon-word pattern in 0.49 s: bright, almost out, bright, dim, bright, dim, back to rest (levels 1, 0.05, 1, 0.2, 1, 0.35, 0.5), and a little shade lays over the card in the dips (up to 30%). Then it is steady until the next one, 4 s after the last began.
  - **Pro is a failing lamp, with sparks.** At random intervals of 1.2 to 4.5 s its light stutters: 6 to 10 steps of 30 to 110 ms, each fully out, nearly out, dim or full (it is often fully dark, and the card is shaded up to 55% while it is), then a last full surge and a settle back to its resting 75% over 0.4 s. At the first time it catches again after going dark, and at the final surge, sparks burst from a random point on the card's edge (top 50%, left 25%, right 20%, bottom 5%): a white-hot flash, 2 to 4 short jagged arcs, and 16 to 28 streaks that fly outward, slow down and fall with gravity (0.25 to 0.7 s). Half the time a second burst follows 0.09 s later. Drawn on a canvas that extends 60 px beyond the card so sparks can leave it; the card does not clip (`overflow` is not hidden). Colors: `--c-accent` glow and a near-white core (`rgb(255 246 252)`), no new hues. The Pro card's glow layer is brighter than Intermediate's (outer glow 44 px and 96 px, inset 52 px).
  - Both effects live in two overlay layers inside the card (`.fx-glow`, `.fx-dark`), so the hover lift moves them with the card.
- Motion (GSAP + ScrollTrigger, all built in `gsap.context()` / `gsap.matchMedia()` created in `ngAfterViewInit` and reverted in `ngOnDestroy`):
  - **Title:** scrubbed reveal (`scrub: true`, `ease: none`): it slides up out of its mask exactly as far as the scroll position says, and back down when scrolling up. The subtitle fades in the same way.
  - **Cards:** one timeline with `toggleActions: 'play none none reverse'`, so scrolling back up past the section plays it backwards. In three columns all three cards appear stacked in the middle card's place (fade up 36 px, `expo.out` 0.5 s, 0.12 s stagger, the middle one on top), then the left and right cards slide out to their columns together (`expo.out`, 0.8 s, no stagger between the two). **They wait for three more wheel notches:** the trigger is the usual "grid top at 80% of the screen" line plus 300 px (3 x about 100 px), so the user scrolls a little more before the cards appear. The extra distance shrinks on a page with little room to scroll (the trigger always stays at least 40 px before the end of the page), and it applies to the three-column layout only. In one column there is no sideways split; cards that arrive together stagger (0.12 s), each reverses when scrolled back above its trigger.
  - **Color comes back slowly:** while arriving a card is grey and at 50% brightness (`.is-emerging`, driven by `--tone` 0 to 1) and returns to full color over 1.8 s (`power2.inOut`); the class is only on while the color is not fully back, so no filter stays on, and it comes back when reversing.
  - **Two elements, two transforms:** GSAP animates the outer `.card-wrap` (opacity, x, y, scale); the hover lift (8 px, Precise, 0.25 s, hover-capable devices only) is CSS on the inner `.card`, so they never fight.
  - **No flash:** the start states (opacity 0) are also in the stylesheet inside `prefers-reduced-motion: no-preference`, and GSAP sets its own start state in the same step it first renders. Hide with opacity, never with a CSS transform: GSAP reads a CSS transform as pixels and keeps it on top of `yPercent` (this left the title stuck 65 px low).
  - `expo.out` and `power2.inOut` are deliberate exceptions to the three curves of §11.
- The seam: a 1 px accent-to-transparent line at the top of the section draws left to right with the scroll (scrubbed). See §14c.
- `prefers-reduced-motion`: `gsap.matchMedia()` adds nothing, and the stylesheet's start states do not apply, so everything is simply visible; no reveal, no lift.

---

## 14e. Home "How it works" section

Last section of Home (`HowItWorksComponent`). Title "How it works", three steps:

| # | Title | Text |
|---|---|---|
| 01 | Input your scramble | Enter the colors on the 3D cube. |
| 02 | Choose your method | Two ways to solve the same cube. Two chips: **Kociemba** (Optimal) and **CFOP** (Human-friendly). |
| 03 | Follow along | Watch the cube solve step by step. |

- **Pinned layout** (width over 860 px and motion allowed): the whole section is pinned with ScrollTrigger (`pin: true`, `scrub: 1`) for 3 screen heights of scrolling; the page ends when the pin ends. The steps sit on the left, all in one place, and cross-fade as the scroll passes 30% and 60% of the pin (6% of the scroll per fade). A thin rail beside them fills (`--c-accent`) with the scroll. The cube is on the right.
- **The cube is driven by the scroll, both ways.** It has no clock: the page gives it two numbers and it draws exactly that (`HowCubeScene`). First 30% of the scroll: the stickers receive their colors one by one (front, right, top first), each with a flash (the scrambled cube starts grey). Then the solve runs from 30% to 100%: the same 17-move solution as the hero cube, move by move, with the Precise curve inside each move. The camera drifts about 0.5 rad around the cube while it solves. Scrolling up undoes all of it. A readout under the cube shows the move in progress ("Move 04/17 U'").
- **Step 2:** Kociemba lights up first (accent border and a 14% accent fill), then CFOP, which stays chosen. `--on` goes 0 to 1 on each chip, scrubbed.
- **Small screens and reduced motion**: no pin, no cube canvas. The steps are stacked, and each shows a still picture of the cube (1: half painted, 2: scrambled, 3: solved), drawn once from the same scene and shown as an image. Changing the window size across the breakpoint rebuilds the right version.
- The scene is a new one rather than a change to the hero scene: the hero cube turns by time, the editor cube is interactive with flat colors, and neither can be driven by a scroll position. It shares the hero's look (palette, materials, lights) and the move logic of `core/cube`. The cube-state math is unit tested (it must start scrambled and end with all 54 stickers on their own face).
- Built in `gsap.context()` / `gsap.matchMedia()` created in `ngAfterViewInit` and reverted in `ngOnDestroy`, and only in the browser (`isPlatformBrowser`).

---

## 14d. Performance rules (Home page)

The Home page runs a 3D scene, three full-page or full-screen canvases and several blended layers at once, so each of them has a budget. None of these rules change how the page looks.

- **One frame loop.** Every animated layer (cube, dots, falling moves) subscribes to `shared/frame-loop.ts`, a single `requestAnimationFrame`. New animated layers must use it, not their own loop.
- **Canvas pixels are the budget.** A canvas costs pixels x 4 bytes of memory and is cleared and uploaded when it changes. So: the viewport-sized falling-moves canvas is drawn at 1 pixel per CSS pixel (it holds about 16 small, faint glyphs); the dots are half resolution; the cube is capped at 1.5x (see below). With the canvases fixed to the viewport, their total no longer grows with the page: about 2.5 MP at 1280 x 800 on a 1x screen, with every canvas of the page counted (measured from the canvas sizes).
- **Background layers draw at 30 frames per second** (dots, falling moves): they move a few pixels per second, so it is not visible, and it halves their cost.
- **Idle means no work.** The glow behind the cube is written at most 30 times a second and only when the values changed. With `prefers-reduced-motion` the cube is drawn only when the camera moves or the window is resized.
- **Do not draw what cannot be seen.** A halo whose lamp is dark is hidden (`visible = false`), which is most of the 54 halos most of the time. The cube stops rendering when it is off screen; the hero's looping animation is paused when the hero is scrolled away; the level cards' effects run only while on screen.
- **Adaptive quality for the cube** (`shared/quality-governor.ts`). If the average frame takes longer than 26 ms (below about 38 fps) for a while, after a 90-frame settle, quality steps down one level and never back up: pixel ratio 1.5, then 1.25, then 1, then 1 with no halos. A gap over 250 ms (tab switch, scrolling away) is ignored. Fast devices never leave level 0.
- **Still open:** the full-page grain (`mix-blend-mode: overlay`) and the glow behind the cube (`screen`) still force the browser to blend large areas; replacing them would change the look, so they stay until a real device shows they are a problem. Measure on a real mid-range laptop and phone with the browser's Performance panel before optimizing further.

---

## 14. Home background layers

Behind the Home hero, from back to front. All of them are Atmosphere register (§11): slow, faint, never louder than the cube or the neon word.

1. **Base:** `--c-main-1`, the `--c-main-4` glow behind the cube (§4) and the fine grain.
2. **Light that follows the lamps.** The cube's lit stickers tint a soft glow around the cube (`.stage::before`, `screen` blend). Its color is the brightness-weighted blend of the lit stickers, pushed away from grey; its position is where the light is on screen; strength rises with how many stickers are lit (0.6 at most, on arrival when all are lit; about 0.4 with two or three lit), and the glow reaches about 46% of the short side of the viewport. It follows with a ~0.18 s smoothing. It adds no object of its own.
3. **Soft dots (bokeh):** about 26 blurred, out-of-focus lights in `--c-accent`, `--c-main-4`, `--c-main-3` and `--c-ink`, drifting up very slowly (under 1% of the height per second), fading in and out over 9–18 s, with a small parallax by depth when the pointer moves (about 26 px at most). They are drawn on a half-resolution canvas. No sparkle, no star-field, no trails, no more than about 30.
4. **Falling moves:** 16 single moves (`R`, `U'`, `F2` …) fall slowly across the whole background at 8–34 px/s, swaying sideways, at `--c-ink` 5–15% opacity. Nearer ones are bigger (14–36 px) and brighter, they fade in and out over the top and bottom 10% of the height, and shift slightly with the pointer (18 px at most). Keep it to about 16: sparse, never a rain. Drawn on a full-resolution canvas in Array. There is no other text in the background; in particular there is no row of solution moves at the bottom.

`prefers-reduced-motion`: the dots and the falling moves are drawn once and stay still, and the glow does not move.

**Scope: the whole Home page, however tall it gets.** The dots and the falling moves are fixed to the viewport (`position: fixed`, one screen in size), so they sit behind every section and cost the same whether the page is two screens or six. Their canvases are sized from the viewport, never from the page. Rule: a canvas bitmap must always be sized from the same box it is drawn in (otherwise the glyphs are squashed; this was a bug once). The falling moves stay at about 16 and run while the page is on screen.

---

## 14c. Hero to next section transition

- **While scrolling (scrubbed, `ease: none`, 0.5 s smoothing):** over the height of the hero, the copy lifts 90 px and fades out, the cube lifts 60 px, shrinks to 93% and fades out, and the pink glow fades out. The seam line (§14b) draws itself as the next section arrives, then its title reveals.
- **Kill rule:** an animation belongs to the section it decorates. Once the hero is fully scrolled out, its own looping animations stop: the cube stops rendering (IntersectionObserver) and the 7 s neon-word loop is paused; they resume when the user scrolls back. The page-wide background (§14) is not the hero's and keeps running. Each component reverts its own GSAP context and ScrollTriggers when it is destroyed, so leaving the page leaves nothing running.
- `prefers-reduced-motion`: no scrubbed transition; nothing moves.

---

## 15. Neon cursor (removed)

Removed in v3.16. Every page uses the normal system cursor. Do not add a custom cursor or a pointer trail.

---

## 13. Open items

- [ ] Array Regular: confirm tabular figures (needed for the timer)
- [ ] Body copy face: Array is dot-matrix (§8.0); decide what sets paragraphs and small text
- [ ] Array: replace the temporary Fontshare stylesheet link in `src/index.html` with a self-hosted file
- [ ] Motion: stagger tiers; which effects (parallax, scrub, pin, horizontal scroll, reveal) go on which page
- [ ] Text animation rules (anti "AI look"): reveal method, banned effects
- [ ] Radius, spacing, border widths
- [ ] Status colors (success / failure / hint): icon and shape scheme
- [ ] Three.js lighting and materials, matched to the tonal layers above

---

## 16. Footer

One footer for every page, rendered once by `App` under the router outlet (`src/app/shared/footer/`). Flat, no shadow or gradient. Background is `--c-main-1` mixed 65% with `--c-main-2` (`color-mix(in srgb, var(--c-main-1) 65%, var(--c-main-2))`): a step lighter and warmer than the page, so it reads as the ground of the page. Muted text on it measures 9.6:1. A 1px `--c-line` rule sits on top.

- **Columns** (three on desktop, stacked at 860px and below): Brand (logo + "Solve smarter. Cube faster."), Creator ("Built by PoHpoh", GitHub and LinkedIn icon links, "Built with Angular · Three.js · GSAP"), Feedback (link to the repository's `/issues`).
- **Links:** icon links are 2.5rem outlined squares (`--c-line-strong`, `--c-ink` on hover) with an `aria-label` that says the link opens in a new tab. All external links use `target="_blank"` and `rel="noopener"`. Focus ring: 1px `--c-accent`. The LinkedIn icon is hidden if `LINKEDIN_URL` in the component is empty.
- **Bottom bar:** one centered line, `© 2026 VeryCube. All rights reserved.`, muted, 0.85rem, in a taller band (min-height 5 to 7rem) under a 1px `--c-line` rule. The version number and the trademark notice are not shown.
- **Wordmark:** "VERYCUBE" in the body face, stretched edge to edge (SVG `textLength`, so it fits whatever font is loaded), `--c-ink` at 6%, decorative (`aria-hidden`), a little cut off at the bottom edge.
- **Motion:** one soft fade-in (0.9 s, enter register) the first time the footer scrolls into view. With reduced motion there is no fade and the footer is simply there.

---

## 17. Solution page and controls

The Solution page (`/solution`, the cube editor) and the shared button and label element (`src/app/shared/ui/`) use the theme. **No new animation:** the only motion is hover color changes (0.2 s, Precise register) and the existing "generating solution" spinner. Nothing fades, slides or scrolls in.

- **Page:** `--c-main-1` background, max width 1240px, the same eyebrow line and heading (Array, `-0.02em`) as Home. One `h1`, "Solution"; the old "VeryCube / very cube, very cute" title is gone.
- **Panels:** two columns (one under 860px): the cube, and the right panel. Both, and the progress panel, are `--c-main-2` mixed 22% into `--c-main-1` (the same as the Home level cards), a 1px `--c-line` border, 1rem radius, no shadow. The right panel is as tall as the cube panel and scrolls inside.
- **Scan Cube:** a neutral outline button with a camera icon at the right end of the page title line (under the title when there is no room), shown only while editing. It opens the scan window (the same modal look as the solve dialog): six side chips, a square viewfinder with thin `--c-ink` corner brackets and no color over the picture (§5), then the nine colors read, to accept or retake. A photo can be uploaded instead of using the camera. The editor changes only after all six sides are read.
- **Panel labels** (Unfolded, Colors, Problems, Method): small uppercase, tracking `0.08em`, `--c-muted` (§10.2).
- **Controls:** three colors only. `accent` is the primary action (Start, Save, Next, Play; solid, `--c-main-1` text) and the outline of Finish. `plum` (`--c-main-4`, `--c-ink` text) is the chosen method. `neutral` is everything else: ink and hairlines (Edit, Reset, Back, Stop, camera views, method choices not picked). Buttons are uppercase with tracking `0.06em`; move chips keep their case. Focus ring: 1px `--c-accent`, 4px offset. Disabled: a faint fill, hairline, dim text.
- **Stages (CFOP):** no stage has its own hue any more. The current stage is the accent (its rule, its name, its band); the others are told apart by name. In a stage, the current move is a solid accent chip, played moves a soft accent chip, the rest a soft neutral chip. The progress scale uses `accent-color: var(--c-accent)`.
- **Status:** "No problems found" and each problem carry an icon (check, or a circled mark) and words, in `--c-muted` / `--c-ink`. They are not colored red or green.
- **Cube picking:** the selected sticker is ringed in `--c-accent`, on the 3D cube and on the unfolded net. **Exception:** a sticker with a problem keeps a red ring (`#ff2d2d`), because it has to read at a glance against every sticker, and the problem list names it in words. Empty stickers stay grey. Sticker colors are untouched (§5).
- **Dialog:** `--c-veil` backdrop, the panel layer at 60%, `--c-line-strong` border, no shadow.

---

## Changelog

- v3.19 — Scan Cube opens a working scan window (§17): camera or photo upload, six sides.
- v3.18 — Scan Cube button on the Solution page (§17), look only.
- v3.17 — Language button in the header (§12), look only; no translation yet.
- v3.16 — Removed the neon cursor from Home (§15): no ring, dot or trail; the system cursor is back.
- v1 — Color: four core colors and three light colors; contrast verified.
- v3.8 — "How it works" section: pinned, scroll-driven cube (§14e); background canvases fixed to the viewport (§14, §14d).
- v3.7 — Performance pass (§14d): shared frame loop, canvas pixel caps, 30 fps background layers, idle-free cursor, hidden dark halos, adaptive cube quality.
- v3.15 — Solution page and controls in the theme (§17): three control colors, accent stage highlight, selection ring in the accent, no new animation.
- v3.14 — Footer bottom bar is one centered copyright line in a taller band (§16).
- v3.13 — Header background is `--c-main-1` mixed 65% with `--c-main-2`, the same as the footer (§12).
- v3.12 — Site footer (§16), background `--c-main-1` mixed with `--c-main-2`.
- v3.11 — Logo added to the header next to the wordmark (§12) and used as the favicon (SVG, with the old .ico kept as a fallback).
- v3.10 — Active header tab is yellow (§12), a recorded exception to §5.
- v3.9 — Intermediate flickers every 4 s (was 5) and Pro's gaps are 1.2 to 4.5 s (was 2.2 to 5.5), so they are noticed (§14b).
- v3.6 — Intermediate card flickers every 5 s; Pro card is a failing lamp with spark bursts; flicker allowed on these two cards (§9, §14b).
- v3.5 — Level cards wait for three more wheel notches before appearing; the left and right cards slide out together (§14b).
- v3.4 — Level section rebuilt to the GSAP spec: scrubbed title, `play none none reverse` cards, `matchMedia` for reduced motion, lifecycle-hook context, start states in CSS (§14b).
- v3.3 — Hero-to-section scrub transition and kill rule (§14c); background layers now cover the whole Home page, fixes squashed falling moves (§14); level cards split out of the middle with colors fading in (§14b).
- v3.2 — Home level-picker section with Beginner / Intermediate / Pro cards (§14b).
- v3.1 — Home call-to-action buttons (§14a); clicking a cube sticker lights only that sticker (§5); cursor ring grows over links and buttons (§15).
- v3.0 — Removed the solution-moves row from the Home background; the hero copy sits higher; neon cursor on Home (§15).
- v2.9 — Stronger glow (§14.2); the two drifting text rows became about 16 single moves falling across the whole background (§14.4).
- v2.8 — Home background layers (§14): glow that follows the lit stickers, soft dots, scramble text rows; floating-lights ban narrowed to allow the dots.
- v2.7 — Header and navigation (§12); routes `/timer`, `/solution`, `/tutorial`.
- v2.6 — Hero cube opening sequence: all lit on arrival, solves itself after 2 s, lights go out 2–3 at a time, then dim lamps. Layer turns are allowed for this solve only.
- v2.5 — Neon word flickers every 7 s (was once only); hero cube stickers are dim lamps that light up in turn (was constantly lit).
- v2.4 — Home hero cube changed from colorless to a scrambled neon six-color cube; added neon cube color tokens (§2.5).
- v2.3 — Easing curves fixed (§11.1); colorless Home hero cube exception (§5); note that Array is a dot-matrix face (§8.0).
- v2.2 — Added competition and tech language (§10), two motion registers (§11), and matching entries in the do-not list.
- v2.1 — Main theme set to competition + a touch of tech; Array is Regular only (hierarchy by size and color, no faux bold).
- v2 — Typography (Khand + Array, Noto Sans SC for Chinese), per-language rules, Home highlight neon spec; neon ban in §7 narrowed to a single exception.
