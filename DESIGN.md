---
name: TempoBuilder
description: A dark, quiet night instrument for endurance training where hairline rules, tabular numbers, and one cyan trace carry the week.
colors:
  ground: "#0B0F15"
  raised: "#151B24"
  surface: "#10151C"
  sunken: "#090C11"
  field-surface: "#0E131A"
  rule: "#1F2732"
  rule-strong: "#323C4A"
  ink-1: "#EEF2F6"
  ink-2: "#A9B4C1"
  ink-3: "#8592A1"
  trace: "#5EB6D8"
  trace-hover: "#82C9E4"
  trace-faint: "#2D4A5A"
  trace-ink: "#06121A"
  selection: "#2C6078"
  scrollbar-thumb: "#323C4A"
  scrollbar-thumb-hover: "#4A5666"
  success: "#5FCFA2"
  warning: "#F0A84A"
  danger: "#F3877A"
  missed: "#E3818F"
  metric-fitness: "#5EB6D8"
  metric-fatigue: "#C08AE8"
  metric-form: "#F0A84A"
  zone-1: "#7F9BB5"
  zone-2: "#4FB89F"
  zone-3: "#D9B44A"
  zone-4: "#EE8A4C"
  zone-5: "#E8667E"
typography:
  page-heading:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  section-heading:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.35
  form-label:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  control:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1
  compact-control:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1
  stat-value:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
rounded:
  compact: "6px"
  control: "8px"
  field: "8px"
  tile: "16px"
  dialog: "16px"
  pill: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  page-inline: "20px"
  page-inline-sm: "28px"
  page-inline-lg: "40px"
components:
  button-primary:
    backgroundColor: "{colors.trace}"
    textColor: "{colors.trace-ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "40px"
  button-compact:
    backgroundColor: "{colors.trace}"
    textColor: "{colors.trace-ink}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
    height: "32px"
  icon-step-button:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    height: "40px"
  field:
    backgroundColor: "{colors.field-surface}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.field}"
    padding: "8px 12px"
    height: "40px"
  tile:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-1}"
    rounded: "{rounded.tile}"
    padding: "16px"
  status-chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "24px"
  switch-track:
    backgroundColor: "{colors.raised}"
    rounded: "{rounded.control}"
    padding: "2px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "12px"
    padding: "0 12px"
    height: "40px"
  session-block-bar:
    backgroundColor: "transparent"
    rounded: "{rounded.compact}"
    height: "32px"
---

# Design System: TempoBuilder

## Overview

**Creative North Star: "Night Instrument"**

TempoBuilder is an indoor bike trainer app: build or pick a structured workout,
ride it on a smart trainer, and review the ride. Onboarding, empty states, and
primary actions lead to the next ride.

The interface is a dark, quiet instrument: one deep ground, hairline rules
instead of heavy cards, tabular numbers wherever a value is read, and a single
cyan trace for what is active. It should feel precise and calm to open every day,
not like a motivational game board.

The authenticated product is the visual authority. `app/globals.css` is the token
implementation.

**Key Characteristics:**

- The workspace offers Light, Auto and Dark. Dark uses one palette across the
  navigation and all workspace pages. The full-screen Ride uses the night palette.
- Hairline rules and tonal layers over heavy cards, borders, and shadows.
- One cyan trace owns primary action, active state, focus, and "now".
- Numbers are the content: large, tabular, with quiet units.
- Monday-first hierarchy with the current week and day easy to locate.
- Text-visible states and persistent keyboard focus.

## Colors

The ground is near-black blue; structure is drawn with rules and one step of
lift. Color is scarce and always means something.

### Neutrals

- **Ground** `{colors.ground}`: page canvas.
- **Raised** `{colors.raised}`: hover fill, switch track, skeletons, avatars.
- **Surface** (`{colors.surface}`, raised mixed 55% into ground): tile fill.
- **Field surface** `{colors.field-surface}`: input fill, slightly below ground.
- **Rule** `{colors.rule}`: ordinary hairline and chart gridline.
  **Rule strong** `{colors.rule-strong}`: control borders, dashed empties, the
  lifted option in a switch.
- **Ink 1** `{colors.ink-1}` primary text and values; **Ink 2** `{colors.ink-2}`
  supporting text and labels; **Ink 3** `{colors.ink-3}` metadata and
  placeholders. Ink 3 on ground passes AA (4.5:1); never go dimmer for text.

### Trace

`{colors.trace}` is the only accent. It marks the one primary action, the active
nav item, the focus ring, the "today" or "now" marker, the planned state, and the
fitness line. Hover is `{colors.trace-hover}`; button text on trace is
`{colors.trace-ink}`. `--brand` and `--brand-tint` (trace at 14%) are the
semantic aliases consumed by shared classes; preserve them. `--band` (trace at
17%) draws the "usual range" band in charts.

### Signal colors

- **Green** `{colors.success}`: better than usual, on plan, completed, saved.
- **Amber** `{colors.warning}`: worse than usual, needs attention, adjusted plan.
- **Danger** `{colors.danger}`: destructive actions and destructive feedback only.
- **Missed** `{colors.missed}`: missed work, kept distinct from danger.
- Each has a 13% tint and 40% border derived with `color-mix`
  (`--status-*-tint`, `--status-*-border`).

**The Signal Rule.** Amber means worse than usual or needs attention; green means
better or on plan. Neutral metrics (volume, counts, durations with no target)
show no signal color at all. Never color a number just to decorate it.

### Training load

Fitness (CTL) `{colors.metric-fitness}` is the trace, fatigue (ATL)
`{colors.metric-fatigue}`, and form (TSB) `{colors.metric-form}`. These three are
reserved for load charts and their legends.

### Intensity zones

`{colors.zone-1}` through `{colors.zone-5}` run cool to hot. They are the only
zone palette: the light workspace defines its own darker steps of the same hues,
and `--color-zone-N-tint` is always the zone color at 16%. `lib/tempo-blocks.ts`
points at these tokens instead of keeping its own hex values. Used by
`SessionBlockBar`, `WorkoutProfile`, block details, and the `.ink-zone-N` classes. Zone color
always travels with a "Z1" to "Z5" label or accessible text.

**Watt readings.** Across Data, Course and YouTube, color the live watt
number and pair it with a visible Z label. Give target, next, block average
and ride average watts their own zone, keeping their labels and units neutral.
Use the same mapping for workout profile targets. Keep times, heart rate and
cadence independent of power zones. Red Z5 describes effort. Show target
deviation separately with a signed watt difference or a labelled meter.

| Power zone | Share of FTP | Theme token |
| --- | --- | --- |
| Z1 Easy / recovery | Below 65% | Blue `--color-zone-1` |
| Z2 Endurance | 65% to below 75% | Teal `--color-zone-2` |
| Z3 Tempo | 75% to below 90% | Gold `--color-zone-3` |
| Z4 Threshold | 90% to below 105% | Orange `--color-zone-4` |
| Z5 VO2 max | 105% and above | Rose red `--color-zone-5` |

Pass the unrounded percentage (100 × watts / rider FTP) to `zoneForPct`
in `lib/workout-catalog/metrics.ts`, which reads `ZONE_BANDS.power`.
Use the watts actually displayed, including target adjustments. Without
valid FTP or a reading, keep watts neutral and omit the inferred zone.
Keep paused live readings neutral. If text contrast is insufficient, use
neutral digits and a zone swatch beside the Z label.

Wherever a list names zones, each row carries its zone color as a small
vertical swatch beside the label, so easy and hard stretches read at a glance:
the workout preview's block rows (a full-height stripe plus the tinted Z chip),
the creator's step list, library block rows, and Profile's heart-rate
zones. Pauses use a neutral swatch. Keep the color to the swatch, chip or bar;
rows themselves stay neutral.

## Typography

**Font:** Instrument Sans, loaded in `app/layout.tsx` as `--font-body`, with
`ui-sans-serif`, `system-ui` fallback. One family throughout.

- **Page heading:** `pageHeadingClassName`; 28px, 30px from `sm`, weight 500,
  `-0.02em`, balanced wrap.
- **Section heading:** `sectionHeadingClassName`; 16px, weight 500.
- **Body:** 14px, relaxed line height. Muted text is never used for essential
  instructions.
- **Labels:** 12 to 13px, weight 500, sentence case. No uppercase tracking labels,
  eyebrows, or section numbers. `eyebrowClassName` is a small sentence-case line.
- **Numbers:** apply `.data` (or `MetricText`, `.metric-text`), which sets
  `tabular-nums`. Required for durations, TSS, RPE, dates, counts, and chart axes.

Use `StatTile` for a standalone metric with a large tabular value, a quiet unit,
and optional detail. Use `MetricPair` from `components/tempobuilder/` inside a `dl` for
compact summaries. Stack the label above the value by default, or use `inline`
for totals that read across. Use `MetricText` for a number within ordinary text.

## Layout

`PageShell` centers one `1440px` wall with `20px` inline padding, `28px` from
`sm`, and `40px` from `lg`. Content is left-aligned inside it: `narrow`
`max-w-3xl`, `default` `max-w-5xl`, `wide` `1140px`, `wall` full width. `TopBar`
reserves a `64px` header band. Rhythm between page groups is `24px`. Content
columns keep `min-width: 0`. Weeks always start on Monday.

### Shell

- Use the floating glass top bar across the workspace. It caps at 1180 px and
  sticks at a safe-area inset above scrolling content. The TempoBuilder mark
  and wordmark link to Ride. Workouts and Activities are quiet tabs with no
  border of their own: ink 2 text, a faint ink fill on hover, and the trace tint
  and trace text when current. The bar is their only container. The account
  menu opens below a 36 px hairline avatar inside a 44 px target.
- Below 768 px, use the mark and named 44 × 44 px navigation icons. Keep the
  account button the same size.
- The Skip to content link moves focus to the page content. Numbered workout
  rides, Send to TempoBuilder and the Block timer use the full viewport.
  Free ride retains the workspace bar. Focused setup replaces the workspace
  pills with step progress and a close button.
- Use the existing TempoBuilder mark from `brand/kit`.

## Elevation & Depth

Tiles use a surface and a one-pixel rule. Interactive tiles lift to raised plus
rule-strong with `--shadow-raised` on hover. The floating bar uses
`--app-glass`, `--shadow-inset` and `--shadow-raised`.
`--shadow-overlay` is for menus, dialogs and drawers.

Ride home and its focused setup pages use a terrain hero with sky gradients,
layered ridges and a perspective floor. `--ride-sky-glow`,
`--ride-sky-middle` and `--ride-sky-horizon` define the sky in each theme.
`--ride-glass` and `--shadow-ride-glass` define the hero cards and setup guide.
`--shadow-ride-sheet` lifts the Recent rides sheet where it overlaps the terrain.
Keep this treatment within the Ride and setup composition.

## Shapes

- **Tiles and surfaces:** `rounded-2xl` via `.tile`.
- **Controls and fields:** `rounded-lg`. Standard is 40px tall; compact is 32px
  tall for dense toolbars and menus with surrounding room.
- **Switch options and compact segments:** `rounded-md`.
- **Chips, badges, avatars, icon step buttons:** full pill or circle.
- Borders are one-pixel rules, not ornament. Avoid mixing unrelated radii within
  one control group.

## Components

### Buttons

Use the exports in `components/ui.tsx`; do not restyle buttons in a route.

- **Primary:** trace fill, `{colors.trace-ink}` text, 40px. Exactly one forward
  action per task.
- **Secondary:** transparent, rule-strong border, ink 1 text; raised on hover.
- **Danger:** danger tint, border, and text. Confirm actions that discard work.
- **Ghost:** trace text, tint on hover, standard or compact.
- **Compact:** 32px, 13px label, for dense lists and command strips. Do not use
  compact buttons beside 40px fields in a form; use the standard tone so the row
  reads as one instrument.
- **Icon step button:** `iconButtonClassName`, a round 40px outlined button for
  period navigation (previous/next week or month). Needs an `aria-label`.
- **Segmented choice:** `getSegmentedChoiceClassName` for form-like selection;
  selected uses trace tint and border.
- **Segmented switch:** `switchTrackClassName` (raised track, `p-0.5`, `gap-0.5`)
  with `getSwitchOptionClassName(selected)`: the active option is lifted on
  rule-strong with ink 1 text; inactive is ink 3. Use for view and range
  switching, not for form values. Size counted options to their labels and
  counts with fixed side padding. Wrap whole options when the track runs out of
  room.
- **Focus and disabled:** every button shows a visible trace ring with offset
  from the ground; disabled stays legible at reduced opacity.

### Tiles

- **`Surface`:** the bordered, padded container for grouped content. Give a
  named section an `aria-labelledby` that points to its visible heading, styled
  with `sectionHeadingClassName`.
- **`StatTile`:** the square of reading, `min-h 7.5rem`, label at the top, value
  pinned low, optional detail. Detail `tone` is `good` (green), `watch` (amber),
  or `neutral` (ink 3); neutral is the default and carries no signal.
- **Interactive tiles** (`a.tile`, `button.tile`, `.tile--interactive`) raise on
  hover and need a visible focus state.
- **`EmptyState`:** a dashed placeholder with a short title, optional
  explanation, and a recovery action when one exists. Place it where the content
  would have been.
- **Notices:** use `noticeBoxClassNames` for bordered information, warnings,
  and errors. Use `successTextClassName` and `dangerTextClassName` for inline
  feedback. Retain the announcement role that matches the interaction.
- **`Badge`:** pill, 24px minimum, tone neutral, brand, success, or warning, with
  text always present.
- **`WorkoutCard`** (`components/library/WorkoutCard.tsx`): the card for both
  Workouts tabs, Ride and Activity. Its title is the one link or button and
  covers the card; a mini profile, a meta line, an optional summary and a footer
  of metrics with tab-specific actions follow. It raises on hover and takes a
  trace border on keyboard focus. Grids are 1 column on phones, then 2–4.
- **`SessionRow`:** Home uses the compact row for completed and skipped
  sessions and the month variant in its week strip. The whole row is a link
  with a trace on hover and focus.

### Fields

`formFieldClassName`, `formSelectClassName`, `formTextareaClassName`: 40px,
`rounded-lg`, field surface, rule-strong border, 14px text, trace border and
40% trace ring on focus. Labels are explicit (`formLabelClassName`, 13px, ink 2);
placeholders are never the only label. Mobile forms keep save and destructive
actions reachable.

### Navigation

`AppShell` and `AppProfileMenu` own authenticated navigation. Workouts and Activities have icons and desktop labels. Their accessible
names stay available when the phone bar shows only icons. The current destination uses `aria-current`,
a tinted surface and the trace color. The account popover groups Profile,
Settings, feedback, Admin for admins, theme and sign-out. Auto follows the
system theme. Light and Dark are saved for the current browser.

### Back navigation

- **Top-level destinations have no back control.** These are the main nav items,
  Profile and Settings.
- **Every page below them has exactly one**, the shared `BackLink`
  (`components/ui.tsx`), passed as `TopBar`'s `back`. It sits on its own row
  above the title, pinned to the shared page container's left edge
  (the `.page-back` wrapper in `app/globals.css`), so
  it is in the same place on every page (on full-bleed pages,
  such as a ride that can't open, it stays in flow above the title): a 16px arrow and the destination name ("Workouts"),
  with "Back to Workouts" as its accessible name. It is 40px tall, 44px on
  mobile, and uses the shared focus ring.
- **The destination is deterministic.** `resolveBackTarget` in
  `lib/app-navigation.ts` maps (route, `from`) to `{ href, label, destination }`.
  It uses the `from=` origin when the route's allowlist accepts it, otherwise
  the route's parent. Origins are allowlisted keys, never URLs. Links into a
  detail page add `from=` with `withBackOrigin`. Never rely on `router.back()`:
  deep links, new tabs and the desktop app have no useful history.
- **Chrome-less screens** (the ride page) use `BackLink variant="compact"`, the
  icon-only form with the same target and accessible name.
- **In-page views** that replace a list, such as the workout editor, use
  `BackButton` with the same look and the list's name.
- A page's own links ("View session", "Start live") and in-flow step controls
  ("Back to preview") are not back controls. Error and not-found pages offer a
  recovery action, not a `BackLink`.

### Starting a workout

Every runnable workout shows one **Start workout** button that opens the shared
chooser (`components/WorkoutStartChooser.tsx`; options from `lib/workout-start.ts`).
The chooser lists only the modes this workout and device support and asks every
time. Each option is a row with an icon, its name and a few words; the full
explanations sit behind **Which one should I pick?** (**How it works** for a
single option). When a workout has more than one option, the best one for
this device stands alone as **Recommended**, with the reason in place of its
hint, above **Other ways to start**: riding in this browser when it has
Bluetooth, otherwise the desktop app on a computer, otherwise the Block timer.
Never add a direct Live, Ride or desktop link beside it; completed, skipped and
stepless sessions show no start.

### Ride cue block

Under the block timer the Ride screen shows a calm cue block, 8 to 12 px below
the timer: the step's cue in full ink (15 to 16 px) and its cadence target as a
quiet chip beside it ("90 rpm"). The live Cadence tile adds the target in muted
text ("target 90") next to the live value. "Next cue" is 13 px in secondary ink
with room above. A next block that ramps reads "75→175 W", never only its
starting watts. Steps without a cue or cadence show no block at all.

### Block timer

`/athlete/live/<id>` is full-bleed like the Ride screen: a slim header (back,
title, Beeps toggle, ⋯ with spoken cues and Restart workout), the current block
card, a compact workout strip, collapsible **Workout blocks**, and a fixed bottom bar with
**Previous**, the round main button (**Start**, **Pause**, **Resume**, **Mark as
done**) and **Next block**. One Start runs the whole workout: a timed block
moves straight into the next, catching up time spent with the screen off. Open
blocks show **No set time** and wait for Next block. Soft beeps count the last
three seconds and mark each new block; beeps and spoken cues are both off by
default, and nothing vibrates. The screen stays awake while it runs.

Tint the current card with the block's zone in both themes and pair that tint
with the written zone badge. Put the target beside the badge and the large
countdown below. Prefer a resolved target such as **178–193 bpm** or **226–250 W**
when profile data is available. For blocks without a prescribed target, use the
zone's Olympiatoppen heart-rate range when maximum heart rate is available.
The **Next** row shows the upcoming zone and duration. Put the block number and
workout time left above the workout strip. Names, repeats, full target labels
and coaching notes live inside **Workout blocks**. The countdown and spacing
scale with screen height so the target, clock, next block and controls fit on
short phones.

### Primary and secondary actions

Each screen keeps its one or two primary actions visible. Secondary and
advanced actions go in a named place: the row or page ⋯ menu, **Advanced
options**, **Connections**, **Filters** or **More details**. Move, don't
remove: every feature stays reachable.

### Charts and data

Charts are hand-written SVG, not a charting library.

- Lines are 2px with `vector-effect: non-scaling-stroke`; gridlines use `--rule`;
  the usual range is a `--band` fill; fitness, fatigue, and form use the
  metric tokens.
- On first render the plot sweeps in with `.chart-reveal` (500ms,
  `--ease-out-expo`).
- Points are keyboard focusable, show a visible focus state, and expose their
  value as text. Every chart has a text title and a summary or legend; color is
  never the only identifier of a series.
- Axis and value numerals use `.data`.

### Workout language

`SessionBlockBar` uses duration-proportional segments; height and color map to
Zone 1 to Zone 5, with an accessible label carrying the same information in text.
When no segments exist, omit the bar instead of rendering an empty image. It is
the compact bar for cards and rows only.

Every full-size workout structure uses `WorkoutProfile`
(`components/WorkoutProfile.tsx`, model in `lib/workout-profile.ts`): session
detail, library detail and Live. The creator plots its tree directly so repeat brackets preserve their exact nesting.
It is one gap-free profile over time; height is %FTP when every effort has a
power target, otherwise an even Z1–Z5 scale. Color follows the continuous zone
ramp in both cases. Repeats are always unrolled so every repetition is drawn in
time; a light bracket over the repeated span names the set ("2 × 18m zone 4 + 3m
recovery", shortened to "2 × 21m" or "2×" when narrow). Never label a single
drawn instance "× 2". A phase row under the profile names each stretch
(Warm-up, Main set or Set N, the zone name for single efforts, Cool-down) with
duration and zone, positioned by time; labels that do not fit drop their detail,
then their text, and keep a tick and tooltip. Selectable profiles have one tab
stop with arrow-key movement and show the selected step's target and note.
On library, community and saved workout detail pages, end the chart labels
with the phase row. The selected-block readout puts watts, a zone-tinted %FTP pill and the
duration in large numerals, and each key effort (work in Z3 or harder lasting
at least a minute, `isKeyEffort`) carries its watts, %FTP and duration above its
bar where they fit, or just the %FTP when the bar is narrow.
The creator provides direct block and bracket selection. Live outlines the current step.
`StatusBadge` shows planned, adjusted, or missed as text. Completed work does not
need a repeated completed badge. The creator pairs the profile with the step list and inspector. Drag reordering has keyboard and explicit move actions.

### Loading and empty

Loading uses `.skeleton`, a raised block with a slow opacity "breathe" (1.6s),
shaped like the content it replaces. No spinners over content that has a known
shape. Empty is `.tile-empty` (above).

## Motion

- Hover, focus, and state changes: 150 to 200ms, `ease-out`.
- Reveals and layout moves (chart sweep): `--ease-out-expo`,
  200 to 500ms.
- Buttons press to `scale(0.98)`. Nothing loops except the skeleton.
- Everything honors `prefers-reduced-motion`: durations collapse to near zero
  globally, and state is still conveyed by color, text, or position.

## Copy

Terse, sentence case, and specific. Say what the thing is, then what to do. No
exclamation marks, filler, emoji, or decorative glyphs; use the icon set
(`lucide-react`, 1.5 to 1.6 stroke).

### Voice and terms

TempoBuilder talks to self-coached endurance athletes. They know sport terms; they do
not know software terms. Write short, plain, friendly sentences in the active
voice and second person ("you"). One idea per sentence. Buttons are concrete
verbs ("Save workout", "Mark as done", "Restore", "Discard"). Errors say what
happened and what to do next ("Could not save this workout. Try again.");
connection failures say "Could not reach TempoBuilder. Check your connection and try
again." Applies to every user-facing string, including service errors the UI
shows, aria labels and confirmation dialogs.

Keep sport terms: FTP, zones (Z1–Z5), intervals, warm-up, cool-down, TSS,
training load, RPE, compliance, heart rate, cadence, ERG, free ride,
fitness, fatigue, form, ramp rate, Olympiatoppen.

One term per concept. Workout parts follow TrainingPeaks and Zwift (blocks) and
Garmin Connect (Repeat), which matches the stored `blocks` model. "Interval" is
only a sport term for hard efforts or a workout type ("Threshold intervals"),
never the name of a part of a workout.

| Concept | Say | Don't say |
| --- | --- | --- |
| A single workout made up of blocks, saved or in the library | **workout** | session, source, entity |
| Your saved workouts / ready-made ones | **My workouts** / **Public library** | your library, catalog |
| One part of a workout; a repeated group of blocks | **block**; **repeat** ("Repeat 4×", "Add repeat") | step, set, segment, interval (block kinds stay **effort**, **recovery**, **warm-up**, **cool-down**) |
| A ride TempoBuilder recorded | **activity** (or **ride**) | completed session, outcome, record |
| Finishing a workout | **done** | complete, log completion |
| Pages | **Ride, Workouts, Activities, Profile, Settings** (capitalized when naming the page) | |
| Training targets on Profile | **training targets** | training metrics |
| Changes not yet saved | **unsaved changes**, "only on this device" | draft, kept on this browser, local recovery, persist |
| Activity data from a device | **recorded data** | measurements, samples, streams, telemetry |
| TSS that can't be calculated | **No TSS** | load unavailable |
| Bike ride without trainer or sensors | **without devices** | targets only |

Never show HTTP codes, field names, IDs, "invalid", "payload", "provider",
"fingerprint", "transaction" or "request key". When a request is malformed or a
key clashes, say "Something went wrong. Reload the page and try again."

**Separators.** Never use the middle dot (·). Between items in a run of stats or
metadata, use a spaced en dash: "48 min – 27.1 km – TSS 69". Prefer something
better where it reads better: a gap between separate UI elements, a comma or
words when the run is really a phrase ("Mon 2 Nov, 08:15"), a line break when
the items are distinct facts. A range keeps an unspaced en dash ("80–95 rpm",
"Z1–Z5"), and a minus sign is "−", so a spaced dash always means a separator.
Put a non-breaking space before the separator dash when it must not start a line.

## Accessibility

- Focus: `:focus-visible` is a 2px trace outline with 2px offset; buttons use a
  2px trace ring with ground offset. Never remove it.
- Targets: 40px for ordinary controls, 44px for touch on mobile (avatar and bottom-bar items). 32px compact controls only where the surrounding context
  gives room.
- Labels: every control has a visible or accessible name; icon-only controls
  need `aria-label`.
- State is text, shape, or position plus color, never color alone.
- Contrast: ink 1, 2, and 3 on ground all pass AA; signal colors are tuned for
  the dark ground and pass for text.
- Keyboard: the account popover supports Escape and focus return. Provide a
  keyboard path for reordering.

## Do's and Don'ts

### Do:

- **Do** read `DESIGN.md`, then `app/globals.css` and the shared owner, before
  adding tokens or primitives.
- **Do** reuse `PageShell`, `TopBar`, `Surface`, `StatTile`, `Badge`,
  `EmptyState`, `SessionRow`, `SessionBlockBar`, `MetricText`, and the shared
  button, switch, and field classes.
- **Do** use semantic CSS variables instead of inline colors or shadows.
- **Do** keep the current week, session state, and next action in one context.
- **Do** reserve trace for one thing per view that is active or primary.

### Don't:

- **Don't** reintroduce a light theme, paper textures, indigo ink, or uppercase
  tracked labels.
- **Don't** turn every region into a floating card; prefer rules and spacing.
- **Don't** color neutral metrics, or use green and amber without meaning.
- **Don't** add gradients, decorative shadows, oversized hero metrics, charting
  libraries, or extra accent roles. See Elevation & Depth for the terrain hero.
- **Don't** use color alone for planned, completed, adjusted, missed, loading,
  error, or success states.

## Interaction Feedback

Before an action, show its target and consequence. During it, distinguish
selection, dragging, and pending persistence. Afterward, make the result easy to
locate. Drags indicate the insertion point and resolve visibly; reduced motion
keeps a clear static cue. Local drafts are never presented as saved. Show
operation-specific pending, success, and failure text at the affected block,
session, or date; preserve drafts on failure, offer recovery, and confirm server
persistence before claiming a save.

### Mobile action clearance

Place fixed mobile editor actions above the bottom safe-area inset.
The full-screen creator and ride controls use the device inset directly.

### Ride device setup

- Workout rides and Free ride open with **Connect your devices** in the setup
  screen. Show trainer / power, heart rate and cadence together. Emphasize
  trainer pairing when no device is connected and offer **Start without devices**
  in the same panel. Once a device is connected, emphasize starting the ride.
  Show Bluetooth blockers in the setup panel and in **Devices** during the ride.
- Keep device controls in one header button on the active ride. Show the device
  icons and names on desktop, the connected roles as icons on a phone, and a
  Bluetooth icon with the number connected where the phone header is narrow.
  **Devices** shows the full names and pairing, disconnect and retry controls.

### Ride controls

- The **Trainer** group in Free ride setup offers **No ERG**, **ERG at a set
  power**, and **Incline**. ERG has a 5 W stepper. Incline starts at 0.0% and
  adjusts from −5% to 20% in 0.5% steps. The browser remembers mode, grade and
  power.
- During free riding, the desktop **Free ride** panel shows the mode beside
  its heading, with the segmented control, the relevant stepper, and one
  muted line about how the trainer responds. The header has room for ride
  actions on one row at 1440 px with the floating workspace bar.
- Below 768 px, the mode choices sit in the ride header and the adjustment
  sits by **Pause** in the bottom bar. Mode choices and stepper buttons have
  44 px touch targets. **No ERG** has no stepper.
- **E** cycles available modes in Free ride and toggles ERG during a workout.
  **+** and **−** change free-ride watts or grade. With workout ERG on, they
  change intensity. With workout ERG off, they change grade if Incline is
  selected. During a ride, choosing ERG or Incline requires a controllable
  trainer.
- Keep mode and grade changes within the current lap and segment. Pausing
  releases the trainer to a flat-road command. Resuming reapplies the mode
  and target.

### Ride entertainment

- One header menu, **Entertainment** (popcorn icon), on the active ride only: **Data only**, **YouTube**, **Ride a course**. While a view is on, the button names it and a × beside it goes straight back to the data screen. V toggles the last view, and opens the menu when there is none. The stage has no header of its own. The open menu must end above the YouTube player. The choice is remembered per browser.
- Leaving a video that plays (or that TempoBuilder paused), or a course ridden 50 m or more since it opened, asks first: **Leave the video?** / **Leave the course?**, with **Keep watching** / **Keep riding it** focused and a button naming the result (**Back to data only**, **Switch to YouTube**, **Switch to the course**, **Play the video**). Nothing else asks. In the desktop app any open video asks, since its state is unknown.
- Desktop keeps the block row, a compact profile chart and the shortcut legend. With YouTube, the player takes all the room left: full window width, narrow rails (power left, heart rate and cadence right), and no shortcut legend below 820 px of height. With a course, the stage is full width and the stats sit over the scene at its edges, never over the rider.
- Phone (under 640 px): no YouTube; the screen is too small for a player beside the stats. the header button (**Ride a course**) turns the course on and off, with no menu (also when YouTube was the remembered view). The stage replaces the profile chart and the block and workout averages, below the live power, heart rate and cadence. The course overlay shows only speed, distance, gradient and the loop profile. In Course view, live power and heart rate are 44px and 32px in the desktop overlay, or 60px and 40px above the scene on phones.
- YouTube is not browsed inside TempoBuilder. The rider uses YouTube itself, signed in with their own recommendations, and brings one video to the ride. The empty view is a calm panel: **Pick a video on YouTube**, an **Open YouTube** button (a named browser window of its own beside the ride, so the ride tab stays visible: "YouTube opens in its own window next to your ride…"; in the desktop app, the system browser), then three short rows: the **Send to TempoBuilder** bookmark ("Drag this to your bookmarks bar. On any YouTube video, click it."), dragging a video's thumbnail or title onto the panel (outlined with **Drop to play** while dragging), and pasting a link (Ctrl/Cmd+V anywhere on the ride screen outside a text field and while no dialog is open, or the **Paste a YouTube link** field). A link dropped anywhere else on the ride screen never navigates away. In the desktop app the bookmark row has **Get the bookmark**, which opens the bookmark page (`/athlete/ride/send` without a link) in the system browser. App versions that block the player (0.2.2 and earlier) show "This version of the desktop app can't play videos. Update the app…" and offer **Open on YouTube** only. **Recently played** (per account, 30-day expiry, **Clear**) sits below as thumbnails.
- The bookmark opens a small TempoBuilder window and then pauses the YouTube video (it doesn't pause when the browser blocks the window, and says "Allow pop-ups for YouTube to send videos to TempoBuilder."). It sends the player's position, 0 included, and none for a live stream. The window hands the video to one open ride in the same browser (the first ride tab to answer) and closes itself: "Sent to your ride – you can close this window". Without a running ride: "No ride is open in this browser.", with **Send to the desktop app** (opens `tempo-ride://video`), **Send again** and **Close**. Signed-out setup returns after sign-in too. The bookmark carries a key private to this browser; a send window opened any other way shows the link with **Send to ride** and **Close** and sends only on that click. Signed out, the window returns to itself after sign-in. A video brought in while entertainment is off or on the course switches to YouTube (asking first when the course is under way).
- First video only (per account and browser): a small block above the picker, "Videos play through YouTube. By continuing, you agree to…", with **Agree and play** and **Not now**; nothing is looked up or embedded before that. The picker ends with one quiet line: YouTube's logo (linked, 24 px, never recoloured), **YouTube Terms of Service** and **YouTube privacy notice**, which unfolds in place. Nothing is shown outside the YouTube view.
- Watching: a slim bar (**← Change video**, title – channel, **Pause with ride**) above the player. A player that hasn't answered within 15 s gives way to **Open on YouTube**, **Try again** and **Change video**. Nothing is drawn over the player; while a link is dragged in, the player gets an outline around it, not over it. The player is never smaller than 200 × 200 px (letterboxed when 16:9 would be shorter); without room for that it offers **Open on YouTube**. YouTube's own full screen is off, so the ride's full screen (F) keeps the stats in view. Every video is checked first; videos made for kids, and any video TempoBuilder can't check (no `YOUTUBE_API_KEY`, failed check), show as a card with **Open on YouTube** instead. The player starts only after the rider brings a video and only while the ride runs (or **Pause with ride** is off), the tab is visible, the player is at least half on screen and no dialog covers it. A dialog over the stage pauses and hides the player; closing it resumes only what TempoBuilder paused. The view keeps its video and time when it remounts, and checks the video again before its player comes back. In the desktop app the rider uses YouTube's own controls: no **Pause with ride**, automatic start, pausing or kept time.
- Course: speed comes from power and gradient (constant ERG watts slow the rider on climbs), in a bike model that the recorder and the view share. The rider's position follows actual speed, gradient and power: tops when riding easy under 25 km/h, hoods at tempo, drops pedalling from 38 km/h, tucked when freewheeling downhill from 45 km/h, seated on the tops from 4 % climbing, out of the saddle for steep efforts, surges and pulling away, and a sprint on the drops from 9 W/kg. Position changes air drag only slightly (about −10 % tucked to +7 % standing). Without a cadence sensor, virtual 50/34 × 11–34 gears set the pedalling cadence (80–100 rpm seated, about 62–82 standing, up to 118 in a sprint), and freewheeling stops the cranks level. The view rides the model every frame and eases toward the recorder's distance, so speed changes smoothly. The course overlay shows no position or gear text. While the ride is paused the course stands still and the rider sits up and waves. Reduced motion draws one still frame a second.
- Workout profile blocks name their length and effort at the bottom when it fits: "5m – 300 W" on one line, else on two, else "300 W", else "300", else nothing. A ramp is "150–250 W", a block without watts its zone, a pause only its length. Blocks still to ride follow the intensity change; the current one is bold. Recorded lines stop where time was skipped. Charts under 160 px drop the legend.
- **Center** keeps three-second power in the middle, heart rate left and cadence right. Reserve saturated digits for live watts. Pair secondary watts with a narrow zone swatch and neutral Z label. Use subdued profile fills with the current block strongest. Keep compliance separate in the deviation meter.
- Group block time, progress, cues, next effort, **Block stats**, Previous and Skip block in a single band. Block stats opens inline with average power, heart rate, cadence and elapsed block time. Place whole-ride clocks and optional ride statistics below the band. Keep Pause and Resume in the same central position with Finish at the edge.
- **Display** remembers visibility on this browser. Essentials and Show all affect only the listed sections. Keep live power, target, block time and ride controls available. Phones use More controls and data. Keep the profile flexible, allow expanded stats to scroll and keep ride controls reachable. Hide the shortcut legend below 820 px.
- With entertainment on, the block row holds **Elapsed**, **Workout left** and **Block left**, each labelled under its number. Phones keep the block clock top right with Elapsed and Workout left on one line under the block progress.
- A failure inside a view stays in the stage (**Try again**, **Turn off**); the ride keeps recording.

## Feature contracts (carried from main)

### Athlete Workouts

Keep **My workouts** and **Public library** visible together as a keyboard
operable tablist with counts and 44px minimum touch targets. Describe the
active collection in one line. Default to **My workouts** when the athlete
has saved workouts and **Public library** otherwise. The URL carries the
explicit tab and any catalog filters.

Every workout is a ride, so Workouts has no sport control and cards and detail
pages carry no sport badge. Older links with a `sport` parameter open the same
list.

Both tabs share one query (`useCollectionQuery`) and one toolbar
(`CollectionControls`): search, Filters and New workout on one row, with New
workout at the right end. On phones the row stays single: Filters becomes an
icon button with a count badge and New workout a square **+** opening the creator. The query lives in the URL for both tabs, so search and filters
survive Back, reload and tab switches. Library-only filters (focus, level,
tags) skip saved workouts.

Show **New workout** across collections. Catalog cards open a read-only detail page and offer
**Customize** in their More options menu. On detail pages keep **Ride now** visible and **Customize** in
More options. Catalog detail links opened from Workouts return to its
Public library tab.

Hide the list header and tabs while the creator is open. On phones also hide workspace navigation. **Customize** opens an unsaved version of a built-in or Community workout. Show the source name and say that Save adds the version to My workouts.
Workouts are one concept. Both tabs share the `WorkoutCard` grid (the same
%FTP or zone profile, meta line, TSS, and IF where efforts have power targets), the search, Filters and sort
toolbar, and the count row. Every card opens a detail page rendered by the
shared `WorkoutDetail` layout: public at `/athlete/library/<slug>`, saved at
`/athlete/workouts/<id>`. Below the header it runs: Intensity profile, the
headline stat tiles (always visible; tags are not shown), Blocks with Time in
zone beside it from `xl`, then How to ride it (Notes for saved workouts).
Blocks name efforts by zone ("Threshold"); key efforts are larger rows with
watts, %FTP and a bar against FTP, while warm-up, recoveries and cool-down stay
small. Saved workouts differ only where ownership does: the
detail page shows **Edit** beside Ride now, and ⋯ adds share
link and Delete; public workouts offer **Customize** in ⋯ instead. Workout
drafts kept on this device appear as an "N unsaved workouts" chip at the right of
the tabs row, opening a popover that names each one with its age and offers
Restore and Discard. Opening a workout that has a draft says "You have unsaved
changes from <age>. Restore them?" inside the editor, with "They're only on this
device." below. Drafts identical to the saved version
are removed. Profile keeps its inline recovery notice, beside its single form. Back returns
to Public library. A clean draft closes without confirmation.

### Editing

New workout opens on templates and recent workouts with an optional name
that follows the prescription. Start empty opens the step list. The profile
stays above the list with duration, TSS, IF and time in zone.

- On desktop, place the palette, tree and inspector below the profile.
  Selecting a profile block syncs the tree. Enter moves from the profile to
  the first inspector field. Rows support drag handles and keyboard reorder.
- On phones, keep the profile compact and show steps on the first screen.
  Open step and repeat editors as bottom sheets. Reserve space for feedback
  outside the sheet's scrolling controls and above the persistent Save actions.
  Start a drag from the grip after a still 400 ms hold. Require a settled drop.
- Step kinds are Steady, Ramp, Rest and Free ride. Put length and power first,
  with cadence, cue and trainer control under Ride options. Group repeats up
  to three levels. Move up and down within a group. Use explicit actions for
  moving into or out of a repeat.
- Numeric fields accept units and commit on Enter or blur. Reject unreadable
  entries with associated inline errors. Show corrections when clamping.
  Use number fields for each duration, power and repeat count.
- Drag lifts the row as an elevated copy that follows the pointer (a touch
  drag holds it clear of the finger). The original slot keeps a faint dashed
  placeholder, a trace-coloured line marks the drop spot and a pill names it
  (Reorder, Into Repeat 2×). Nothing covers an add or edit control while it
  is open to drop on.
- Toasts and Undo appear in the status strip only while live; the desktop
  page shows no blank footer otherwise. Dialogs and sheets reserve that row
  below their form, collapse it while the keyboard is open, and never show a
  toast from before they opened. Sheets have a grab handle and a sticky
  full-width **Done** footer with safe-area padding.
- Save and Save and ride share the same prescription. Save and ride opens the
  saved workout's start chooser. Undo and redo announce the affected edit in
  reserved space. Support Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z and Ctrl/Cmd+S.

Profile uses the shared field controls for heart-rate maximum, FTP and cycling
threshold heart rate. Show the calculated Olympiatoppen heart-rate BPM bands
beside HRmax. Keep its save action and explicit saved,
unsaved, pending, and error feedback in a viewport-pinned footer (with the
device safe area on mobile), with content space reserved below the form. Workout blocks show
the selected zone's resolved target and keep other target systems out of that
block's readout.

## Feature feedback contracts

In the workout creator, chart bar height follows the step's power as a share of FTP; a ramp is drawn as a slope and a free-ride step as a hatched, neutral bar with no target. Saved-workout charts draw free ride the same way, label it Free ride and leave it out of NP, work and effort figures. Resolve FTP and HRmax percentages for the current user, and expose only the current step's relevant target in its inspector and spoken chart label.

Functional repairs must preserve or improve usability. Prefer simpler flows and
visual feedback at the affected block or session. Keep the
existing visual identity, explicit labels, keyboard controls, and touch
alternatives; drag-and-drop must never be the sole way to perform an action.

Before an action, show its target and consequence. During an action, distinguish
selection, dragging, and pending persistence. Afterward, make the resulting
placement or change easy to locate. A drag should indicate the insertion point
and visibly resolve into the resulting item; reduced-motion mode must retain a
clear static cue. Local draft changes must not be presented as saved data.

Show operation-specific pending, success, and failure feedback. Preserve drafts
and useful context on failure, provide a clear recovery action, and confirm
server persistence before claiming a save. Pair visual cues with meaningful
text or accessible announcements; do not rely on color, motion, or distant
banners alone. Reuse shared semantic tokens and component owners.

Recovery offers explicit Restore and Discard actions with timestamps and
says the changes are only on this device. Present stale workout edits as new copies rather than
silently overwriting the saved source. Live restores paused; counting elapsed
time is a separate explicit choice, and Finish remains the persistence action.
Ride recovery shows the recorded time and last checkpoint, and offers
**Restore paused ride**, **Save what I have** and **Download backup**. If the
workout can't be restored, the recording can still be saved. **Discard…** opens
a destructive confirmation with **Keep ride** focused first. Show checkpoint
write failures on the ride screen and cleanup failures in the confirmation.
The Profile Account section stays outside its training form and save bar's
meaning: session controls, sign-in capability, connection access and downloads
are independently actionable. Export omissions must be visible before download.

### Compact feedback

Shell feedback uses a content-sized frame capped at 480px, centered within the
available content column. Use 12px inline / 8px block padding, a 12px gap,
and an icon-only dismiss control with a 44px mobile target. Feedback clears
Profile save actions; sync errors do not overlap notices.

### Session detail

The DOM order is the phone order: header, Workout overview, the logging or
result card (How did it go?, Result or Skipped), Steps and Description. Recorded activities open with the review below. When the
content area is at least 56rem wide,
the logging card moves to a 320px side column beside the overview; it is
sticky on tall viewports unless it holds a recorded outcome. Opening the
planned adjustment or outcome correction editor returns the page to one column.
The header Mark as done link scrolls to the card and focuses the note.
A saved ride with recorded data puts **Post to Strava** (secondary) in the
header. Until uploaded, review shows **Not uploaded to Strava**. Once posted it
reads **Posted to Strava** with a **View on Strava** link. The post sheet
shows editable Title and Description, with **Not now** and **Post to Strava**;
the .tcx fallback stays in the sheet.

### Recorded activity review

Lead with measured duration, distance, power, load, heart rate and cadence
where available. Show the result note and the workouts and free ride time in
the same recording.

**What you rode** shows recorded traces on a common clock, with bands for
each workout and free-ride span. Hover, touch and arrow keys move the shared
readout. **Block by block** shows the duration, average power and average
heart rate of the ridden blocks. For a linked workout URL, highlight its
spans and link to the primary activity.

### My activities

`/athlete/activity` (**My activities**) lists rides recorded in TempoBuilder.
The name filter searches the saved ride title and every workout ridden. It
stays in the URL and applies to totals and pagination. Cards are grouped by
month with the ride title, date, duration, and a compact power or heart-rate
trace where available. Each card shows **Not uploaded to Strava** or a
**Posted to Strava** link. The footer shows distance, average power or heart
rate and TSS when available.

### Welcome and ride setup

The signed-out welcome uses Night Instrument colors and the TempoBuilder ridge
as a canvas field. Create account and Sign in are available on first paint.
Reduced motion shows a still frame.

New riders can set cycling FTP or skip it. The slider starts at 200 W.
The setup previews show a short block change and pause in hidden tabs.

### Ride home

Lead with **Ready to ride?** and two glass cards over the terrain. **Free ride**
has the road ridge and the filled **Start free ride** action. **Workout** shows
the three most recently saved or edited workouts, their profiles and round
start controls, with **Browse workouts** as a secondary action. A rider with
no saved workouts or rides sees **Get on the bike.** and recent Community
workouts in the Workout card.

Put the setup guide below the cards. Its three chips link to focused Trainer,
FTP and Strava pages. Complete Trainer from a successful pairing on this
device, FTP from the Profile value and Strava from the connection. Hide the
guide once all three are complete. Setup pages use the same terrain, one
focused panel and the relevant primary action. Keep a way to skip a step and
close the flow. Use the official Connect with Strava assets in the two themes.
Floor motion follows scroll and stays still with reduced motion.

Show up to three recent rides on the sheet below the hero, with the recorded
trace and measurements where available. Connected riders see upload or status
actions. Put recovery at the top of the hero. While recovery offers a primary
action, give **Start free ride** the secondary treatment.
