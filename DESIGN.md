---
name: Tempo Ride
description: A dark, quiet night instrument for indoor cycling with hairline rules, tabular numbers and colour reserved for intensity zones.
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
  ink-hover: "#CFD6DE"
  action-ink: "#0B0F15"
  selection: "#3A4452"
  scrollbar-thumb: "#323C4A"
  success: "#5FCFA2"
  warning: "#F0A84A"
  danger: "#F3877A"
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
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.action-ink}"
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
    backgroundColor: "{colors.ink-1}"
    textColor: "{colors.action-ink}"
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

# Design System: Tempo Ride

## Overview

**Creative North Star: "Night Instrument"**

Tempo is an indoor bike trainer app: build or pick a structured workout,
ride it on a smart trainer, and review the ride. Onboarding, empty states, and
primary actions lead to the next ride.

The interface is a dark, quiet instrument: one deep ground, hairline rules
instead of heavy cards, tabular numbers wherever a value is read, and ink (white on
dark, near-black on light) for what is active. Colour belongs to the training data. It should feel precise and calm to open every day,
not like a motivational game board.

The authenticated product is the visual authority. `app/globals.css` is the token
implementation.

**Key Characteristics:**

- The workspace offers Light, Auto and Dark. Dark uses one palette across the
  navigation and all workspace pages. The full-screen Ride uses the night palette.
- Hairline rules and tonal layers over heavy cards, borders, and shadows.
- Ink owns primary action, active state, focus, and "now". Intensity zones are the
  only bright colours on a page.
- Numbers are the content: large, tabular, with quiet units.
- Free ride and structured workouts are easy to start from Home.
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
  **Rule strong** `{colors.rule-strong}`: control borders and dashed empties.
- **Ink 1** `{colors.ink-1}` primary text and values; **Ink 2** `{colors.ink-2}`
  supporting text and labels; **Ink 3** `{colors.ink-3}` metadata and
  placeholders. Ink 3 on ground passes AA (4.5:1); never go dimmer for text.

### The Zone Colour Rule

Bright colour means training intensity. Zone colours appear in workouts, recorded
rides, live power and zone tables, and nowhere as decoration. Everything else is
ink, grey and hairline borders: buttons, links, navigation, selection, icons,
illustrations, backgrounds and menus. No glow, coloured shadow, coloured gradient
or saturated artwork. Illustrations and terrain are thin, quiet neutral lines.

The exceptions are small: signal colours (below), the Tempo mark, and
partner artwork such as Strava and YouTube. The 3D course uses its own landscape
and kit palette. Course instruments follow the usual zone colors. Customize uses
the kit and bike colors in its preview and swatches.

### Action ink

`--brand` is ink 1 in both themes. It marks the one primary action, the active nav
item, selection, the focus ring and the "now" marker. Hover is `--signal-hover`;
text on a filled button is `--signal-ink`. `--brand-tint` (ink 1 at 9%, 7% in light)
fills selected and hovered controls. Since links no longer differ by colour, links
inside text are underlined; standalone links use weight, an arrow or a border.

### Signal colors

- **Green** `{colors.success}`: better than usual, on plan, completed, saved.
- **Amber** `{colors.warning}`: worse than usual, needs attention, adjusted plan.
- **Danger** `{colors.danger}`: destructive actions and destructive feedback only.
- Keep signals small: a dot, icon, short label or number. Green and amber surfaces
  use a 5% tint and 24% border (`--status-*-tint`, `--status-*-border`).

**The Signal Rule.** Amber means worse than usual or needs attention; green means
better or on plan. Neutral metrics (volume, counts, durations with no target)
show no signal color at all. Never color a number just to decorate it.

### Intensity zones

`{colors.zone-1}` through `{colors.zone-5}` run cool to hot. They are the only
zone palette: the light workspace defines its own darker steps of the same hues,
and `--color-zone-N-tint` is always the zone color at 16%. `lib/tempo-blocks.ts`
points at these tokens instead of keeping its own hex values. Used by
`SessionBlockBar`, `WorkoutProfile`, block details, and the `.ink-zone-N` classes. Zone color
always travels with a "Z1" to "Z5" label or accessible text.

**Watt readings.** Across Data, Course and YouTube, live power and its target
are one component, `PowerTarget`. A marker slides along a lane whose green window
is the target, and one line says **On target**, "26 W under" or "21 W over". Beside
a target the watt number stays ink and only the status is colored, so a green zone
never passes for being on target. Without a watt target the target disappears, the
lane shows the five zones and the number takes its zone's color. Always show the
Z label or the zone's name. Give target, next, block average
and ride average watts their own zone, keeping their labels and units neutral.
Use the same mapping for workout profile targets. Keep times, heart rate and
cadence independent of power zones. Red Z5 describes effort. An ERG
target set in a free ride is judged like a workout's.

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
and optional detail. Use `MetricPair` from `components/tempo/` inside a `dl` for
compact summaries. Stack the label above the value by default, or use `inline`
for totals that read across. Use `MetricText` for a number within ordinary text.

## Layout

`PageShell` centers one `1440px` wall with `20px` inline padding, `28px` from
`sm`, and `40px` from `lg`. Content is left-aligned inside it: `narrow`
`max-w-3xl`, `default` `max-w-5xl`, `wide` `1140px`, `wall` full width. `TopBar`
reserves a `64px` header band. Rhythm between page groups is `24px`. Content
columns keep `min-width: 0`.

### Shell

- Use the opaque top bar across the workspace. It caps at 1180 px and
  sticks at a safe-area inset above scrolling content. The Tempo mark
  and wordmark link to Home. Home, Workouts and Activities are quiet tabs with no
  border of their own: ink 2 text, a faint ink fill on hover, and an ink tint
  and ink 1 text when current. The bar is their only container. The account
  menu opens below a 36 px hairline avatar inside a 44 px target.
- Below 768 px, use the mark and stack each tab's icon above its label, at least
  60 × 48 px. Labels stay visible at every width. Home is current only on the
  front page.
- Pages outside the workspace (sign-in, Privacy, the download page) use
  `SiteHeader`: the mark and wordmark link to `/`, which opens Home for signed-in riders.
- The Skip to content link moves focus to the page content. Free rides, workout
  rides, Send to Tempo and the Block timer use the full viewport.
  Focused setup replaces the workspace pills with step progress and a close button.
- Use the existing Tempo mark from `brand/kit`.

## Elevation & Depth

The top bar sits at the top of the page and scrolls away with it; it is never sticky.
Tiles and the top bar use opaque theme surfaces with one-pixel borders.
Interactive tiles use raised and rule-strong on hover. Reserve `--shadow-overlay`
for menus, dialogs and drawers.

Ride home and focused setup use flat, bordered cards that follow the current
theme. Neutral line illustrations sit over faint neutral terrain contours.
Keep contours clear of text and controls. Recent rides retain their recorded
traces and intensity colours.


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

- **Primary:** ink 1 fill, `--signal-ink` text, 40px. Exactly one forward
  action per task.
- **Secondary:** transparent, rule-strong border, ink 1 text; raised on hover.
- **Danger:** danger tint, border, and text. Confirm actions that discard work.
- **Ghost:** ink 1 text, tint on hover, standard or compact.
- **Compact:** 32px, 13px label, for dense lists and command strips. Do not use
  compact buttons beside 40px fields in a form; use the standard tone so the row
  reads as one instrument.
- **Icon step button:** `iconButtonClassName`, a round 40px outlined button for
  stepping through options. Needs an `aria-label`.
- **Segmented choice:** `getSegmentedChoiceClassName` for form-like selection;
  selected uses an ink tint and ink border.
- **Segmented switch:** `switchTrackClassName` (raised track, `p-0.5`, `gap-0.5`)
  with `getSwitchOptionClassName(selected)`: the active option uses an ink border and faint ink tint with ink 1 text; inactive is ink 3. Use for view and range
  switching, not for form values. Size counted options to their labels and
  counts with fixed side padding. Wrap whole options when the track runs out of
  room.
- **Focus and disabled:** every button shows a visible ink ring with offset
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
- **`WorkoutCard`** (`components/library/WorkoutCard.tsx`): the card for all three
  Workouts tabs, Ride and Activity. Its title is the one link or button and
  covers the card; a mini profile, a meta line, an optional summary and a footer
  of metrics with tab-specific actions follow. It raises on hover and takes a
  ink border on keyboard focus. Grids are 1 column on phones, then 2–4.

### Fields

`formFieldClassName`, `formSelectClassName`, `formTextareaClassName`: 40px,
`rounded-lg`, field surface, ink 3 border, 14px text, ink border and
40% ink ring on focus. Labels are explicit (`formLabelClassName`, 13px, ink 2);
placeholders are never the only label. Mobile forms keep save and destructive
actions reachable.

### Navigation

`AppShell` and `AppProfileMenu` own authenticated navigation. Home, Workouts and Activities have icons and labels at every width. The current destination uses `aria-current`,
a tinted surface and ink 1. The account popover groups Profile,
Settings, Customize rider and bike, feedback, Admin for admins, theme and sign-out. Auto follows the
system theme. Light and Dark are saved for the current browser.

### Back navigation

- **Top-level destinations have no back control.** These are the main nav items,
  Profile, Settings and Customize rider and bike.
- **Every page below them has exactly one**, the shared `BackLink`
  (`components/ui.tsx`), passed as `TopBar`'s `back`. It sits on its own row
  above the title, pinned to the shared page container's left edge
  (the `.page-back` wrapper in `app/globals.css`), so
  it is in the same place on every page (on full-bleed pages,
  such as a ride that can't open, it stays in flow above the title): a 16px arrow and the destination name ("Workouts"),
  with "Back to Workouts" as its accessible name. Every back control is outlined
  (`--border-strong`), in all its forms, so it reads as a button. It is 40px tall, 44px on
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
Never add a direct Live, Ride or desktop link beside it; completed and
stepless sessions show no start.

### Ride block text

The Ride screen names the block, its position and what comes next. It shows no
coaching text; a step's cue stays with the workout. The live Cadence reading adds
the target in muted text ("target 90"). A next block that ramps reads
"75→175 W", never only its starting watts.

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
  the usual range is a faint neutral fill; fitness, fatigue, and form use the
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
with the phase row. Put the hint or selected block below a thin line, both
starting at the chart's left edge, without previous and next buttons. The selected-block readout puts watts, a zone-tinted %FTP pill and the
duration in large numerals, and each key effort (work in Z3 or harder lasting
at least a minute, `isKeyEffort`) carries its watts, %FTP and duration above its
bar where they fit, or just the %FTP when the bar is narrow.
The creator provides direct block and bracket selection. Live outlines the current step.
`StatusBadge` presents the session status as text. The creator pairs the profile with the step list and inspector. Drag reordering has keyboard and explicit move actions.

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

Tempo talks to self-coached endurance athletes. They know sport terms; they do
not know software terms. Write short, plain, friendly sentences in the active
voice and second person ("you"). One idea per sentence. Buttons are concrete
verbs ("Save workout", "Mark as done", "Restore", "Discard"). Errors say what
happened and what to do next ("Could not save this workout. Try again.");
connection failures say "Could not reach Tempo. Check your connection and try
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
| A ride Tempo recorded | **activity** (or **ride**) | completed session, outcome, record |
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

- Focus: `:focus-visible` is a 2px ink outline with 2px offset; buttons use a
  2px ink ring with ground offset. Never remove it.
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
  `EmptyState`, `SessionBlockBar`, `MetricText`, and the shared
  button, switch, and field classes.
- **Do** use semantic CSS variables instead of inline colors or shadows.
- **Do** keep ride state, recording feedback and the next action together.
- **Do** use one filled primary action per task.

### Don't:

- **Don't** reintroduce a light theme, paper textures, indigo ink, or uppercase
  tracked labels.
- **Don't** turn every region into a floating card; prefer rules and spacing.
- **Don't** color neutral metrics, or use green and amber without meaning.
- **Don't** add gradients, decorative shadows, oversized hero metrics, charting
  libraries, or extra accent roles. See Elevation & Depth for the terrain hero.
- **Don't** use color alone for planned, completed, adjusted, loading,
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

- Workout rides and Free ride share one frame and one centered column, up to
  768 px wide: the compact step card, then the session under it. A workout shows
  its title, duration, planned TSS and a profile. Short intervals are
  named as a set on one line each: efforts above it ("40s – 363 W"), recoveries
  at its foot. A free ride shows only its name and
  what it means, since the route comes last. From 768 px wide everything fits
  without scrolling. In Free ride the main button stays in place between steps.
  The **Screen** step of a workout uses a shorter card instead of empty space.
- The three steps stay on one page. Show progress,
  summarize completed steps and let riders revisit them with those summaries
  or an outlined **Back** button. Keep choices and connections. Focus the new
  heading. Only **Next** and **Start** use the filled action style.
- **Connect your devices** lists trainer / power, heart rate and cadence with
  matching outlined buttons, side by side from 640 px. Mark cadence optional,
  since most trainers send it. Show Bluetooth blockers here and in **Devices**
  during the ride. **Next** always works.
- **Choose your screen** offers **Route**, **Data**, then **YouTube**. Default
  to Route unless the browser remembers a choice, including Data. Phones omit
  YouTube and show Route for a remembered video view.
  A muted line beside the heading says the view can change during the ride.
  Free ride calls this step **Settings** and adds **Choose your trainer mode**
  under a divider.
- **Choose your route** gives Lakeside Loop, Riverside Flats, World Tour and Drammen one tile each, two by two from 640 px and one per row below that,
  with distance and climb over a small painting in the ride view's colours. Its
  foreground is the route's elevation on a shared scale. Routes with most riders
  online come first, the rest in their usual order. The order is set on entering
  the step: counts that arrive later show without moving or resizing tiles, and
  unknown counts keep the usual order. End with **Start ride**, **Start free ride** or **Start
  without devices**. Keep connection problems and retry controls visible.
  With a trainer, wait for the first watts and offer **Start anyway**.
- Keep the session visible in every step, with FTP warnings below the chart. Keep unsaved ride notices
  outside these steps.
- Keep device controls in one header button on the active ride. Show the device
  icons and names on desktop, the connected roles as icons on a phone, and a
  Bluetooth icon with the number connected where the phone header is narrow.
  **Devices** shows the full names and pairing, disconnect and retry controls.

### Ride controls

- The **Trainer** group in Free ride setup offers **No ERG**, **ERG at a set
  power**, and **Incline**. ERG has a 5 W stepper. Incline starts at 0.0% and
  adjusts from −5% to 20% in 0.5% steps. The browser remembers mode, grade and
  power.
- On desktop, the trainer's controls sit in the header immediately before Devices, in
  every view: ERG on/off during a workout or the mode menu in Free ride, then − value +,
  in one frame with a divider. They never move into the hamburger menu. The note about
  a missing trainer sits left of the ride buttons. Below 768 px the stepper sits by **Pause**. **No ERG** has no stepper.
- The active ride header is always one row (`RideHeaderRow`). Controls that don't
  fit move into a hamburger menu, in this order: full screen, **Settings**,
  Switch, trainer mode (phones only), then View, the workout button and Devices last.
  They return as soon as there is room. On phones the hamburger opens **Ride
  controls**, which also holds more data, so it always shows. Targets are 44 px.
- Both header menus show the current choice and a chevron. The gear opens
  **Settings** without pausing the ride: what to show on screen, then the keyboard
  shortcuts, and a note when the computer may sleep. Phones have the same in **Ride controls**.
- **E** cycles available modes in Free ride and toggles ERG during a workout.
  **+** and **−** change free-ride watts or grade. With workout ERG on, they
  change intensity. With workout ERG off, they change grade if Incline is
  selected. Without a controllable trainer, keep the choice and explain why
  the trainer cannot apply it yet.
- Keep mode and grade changes within the current lap and segment. Pausing
  releases the trainer to a flat-road command. Resuming reapplies the mode
  and target.

- Desktop views share one bar under the header (`rideBar`): the ride's clocks, Previous and Skip (icons when narrow), **Pause** and **Finish** on
  the right. These never move when the view changes. The views differ in weight: the course gives the room
  to the scene, **Data only** to the numbers and the chart, **YouTube** to the video.
- Nothing adds a strip under the header during a ride. One message at a time, the most important first
  (`rideNotice`), sits left of them, on its own line when narrow, and above the buttons on a
  phone.
- While paused, **Resume** pulses slowly (a still ring with reduced motion). Nothing is recorded then, so
  after 1.5 s of pedalling the notice says "You’re pedalling, but the ride is paused. Press Resume to keep recording."

### Customize rider and bike

- Keep the course rider in view while choosing Rider or Bike parts. Allow drag
  and button rotation, frame the chosen part and offer Full view. Skip camera
  transitions for reduced motion. Keep the controls usable without WebGL.
- Use named radio groups with 44 px targets. Show the selected color name and
  mark the selected swatch with an ink ring. Save is explicit. Reset to default
  changes the local choices. Ask before discarding unsaved changes.
- Options that belong to one part share its section: Sleeve stripe sits under
  Jersey and starts at No stripe. Hair (Braid, Ponytail, Low bun) sits under Body
  for the female rider only, and the preview turns to show it from behind. Wheel types are equal-width buttons.
- Socks are always white, as a running joke. Show the other sock colors faded and disabled, and don't explain why.
- Every option is free. Keep clothing colors realistic and rims dark carbon.

### Ride entertainment

- The active ride’s **View** menu offers **Ride a course** (the default), **Data only**, then **YouTube**. V switches between the data and the last other view. The stage has no header of its own. The open menu must end above the YouTube player. The choice is remembered per browser.
- Leaving a video that plays (or that Tempo paused) asks first: **Leave the video?**, with **Keep watching** focused and a button naming the result (**Back to data only**, **Switch to the course**). Leaving the course never asks, since the ride goes on along it. In the desktop app any open video asks, since its state is unknown.
- On desktop, YouTube gives the room to the player: the largest 16:9 that fits, centred on the window, with equal space above (header and ride bar) and below (video controls and a compact profile chart). Power sits left of it; the workout's block, heart rate and cadence sit right. Below 1024 px these become a row under the player. A course fills the whole window, behind the header too. There the header has no bar of its own: the title and each control sit on the same dark translucent backing as the panels, so they stay clear over sky, snow and white houses. The ride bar floats right below it. Every other view keeps the solid header, with its buttons in the same places. Every gray ride panel, the ride bar included, takes its padding and background from `components/ride/panel.ts`, sits 20px from the screen edge (12px on phones) and 8px from its neighbours. The stats start below them at the edges, never over the rider, and the profile chart floats along the bottom on the same kind of panel. During a workout the course’s own block panel names the block and counts it down, so the controls don’t repeat it. No ride view lists the workouts and free riding that make up the ride.
- On phones (under 768 px in Free ride, under 640 px during a workout), the menu offers **Data only** and **Ride a course**. A remembered YouTube view shows the course instead. The stage replaces the profile chart and the block and workout averages, below the live power, heart rate and cadence. The course overlay includes speed, distance, gradient and the course map. On short phones (up to 760px tall), place the course first in the scrollable area with compact readings at its lower corners. Keep the full metrics and clocks below. In Course view, live power and heart rate are 44px and 32px in the desktop overlay, or 60px and 40px above the scene on phones.
- YouTube is not browsed inside Tempo. The rider uses YouTube itself, signed in with their own recommendations, and brings one video to the ride. The empty view is a calm panel: **Pick a video on YouTube**, an **Open YouTube** button (a named browser window of its own beside the ride, so the ride tab stays visible: "YouTube opens in its own window next to your ride…"; in the desktop app, the system browser), then three short rows: the **Send to Tempo** bookmark ("Drag this to your bookmarks bar. On any YouTube video, click it."), dragging a video's thumbnail or title onto the panel (outlined with **Drop to play** while dragging), and pasting a link (Ctrl/Cmd+V anywhere on the ride screen outside a text field and while no dialog is open, or the **Paste a YouTube link** field). A link dropped anywhere else on the ride screen never navigates away. In the desktop app the bookmark row has **Get the bookmark**, which opens the bookmark page (`/athlete/ride/send` without a link) in the system browser. App versions that block the player (0.2.2 and earlier) show "This version of the desktop app can't play videos. Update the app…" and offer **Open on YouTube** only. **Recently played** (per account, 30-day expiry, **Clear**) sits below as thumbnails.
- The bookmark opens a small Tempo window and then pauses the YouTube video (it doesn't pause when the browser blocks the window, and says "Allow pop-ups for YouTube to send videos to Tempo."). It sends the player's position, 0 included, and none for a live stream. The window hands the video to one open ride in the same browser (the first ride tab to answer) and closes itself: "Sent to your ride – you can close this window". Without a running ride: "No ride is open in this browser.", with **Send to the desktop app** (opens `tempo-ride://video`), **Send again** and **Close**. Signed-out setup returns after sign-in too. The bookmark carries a key private to this browser; a send window opened any other way shows the link with **Send to ride** and **Close** and sends only on that click. Signed out, the window returns to itself after sign-in. A video brought in while entertainment is off or on the course switches to YouTube.
- First video only (per account and browser): a small block above the picker, "Videos play through YouTube. By continuing, you agree to…", with **Agree and play** and **Not now**; nothing is looked up or embedded before that. The picker ends with one quiet line: YouTube's logo (linked, 24 px, never recoloured), **YouTube Terms of Service** and **YouTube privacy notice**, which unfolds in place. Nothing is shown outside the YouTube view.
- Watching: a slim bar (**← Change video**, title – channel, **Pause with ride**) under the player. A player that hasn't answered within 15 s gives way to **Open on YouTube**, **Try again** and **Change video**. Nothing is drawn over the player; while a link is dragged in, the player gets an outline around it, not over it. The player is never smaller than 200 × 200 px (letterboxed when 16:9 would be shorter); without room for that it offers **Open on YouTube**. YouTube's own full screen is off, so the ride's full screen (F) keeps the stats in view. Every video is checked first; videos made for kids, and any video Tempo can't check (no `YOUTUBE_API_KEY`, failed check), show as a card with **Open on YouTube** instead. The player starts only after the rider brings a video and only while the ride runs (or **Pause with ride** is off), the tab is visible, the player is at least half on screen and no dialog covers it. A dialog over the stage pauses and hides the player; closing it resumes only what Tempo paused. The view keeps its video and time when it remounts, and checks the video again before its player comes back. In the desktop app the rider uses YouTube's own controls: no **Pause with ride**, automatic start, pausing or kept time.
- In Course, show the current block, countdown, target and progress at the upper left, level with the ride buttons where there is room, during structured workouts. Preview the next block and its duration and target where space permits. Announce Free ride after the last block and remove the panel outside workouts. Keep speed, distance and gradient at the upper right.
- In Course, two boxes at the lower left: power / target over the target lane, with the target a little over half the size of live power as in every view, then heart rate and cadence, on shared columns. The zone sits beside the label. The panel at the lower right follows the rider over about half the course's width with north up, stopping at its edges, above the elevation of a third of the lap, most of it ahead. The start is a white square, the ridden part white and the rider blue. Drammen keeps its true shape and the river. The invented routes are curled into a loop, since their roads never return to the start.
- The course is drawn at most 60 times a second on any screen. Settings offers 30 or 60 fps (60 unless chosen), remembered per browser.
- The 3D camera trails turns, settles behind on straights and pulls back slightly at high speed. Use the original 2D scene for reduced motion or when WebGL is unavailable; it draws the same saved clothes, frame and wheels, with dark colors lifted to stay visible.
- The 3D rider's jersey is one surface from back to sleeve, so shoulders stay smooth in every position. The shorts run in one surface from the lower back over the seat into each thigh, and knees and elbows bend inside one skin. The body is smooth-shaded; colors change at crisp edges. The face is visible through the smoked visor of a long-tailed aero helmet with TEMPO on each side. The default kit has a royal blue helmet and jersey, midnight shorts, white socks and white shoes with a dark sole and two dials. The bike is smooth too: its tubes are curved surfaces that swell where they meet, and only painted parts and gloss rims reflect the sun. The default bike has a midnight blue frame, a rear disc and a deep front rim with white TEMPO lettering. Sleeves are plain unless the rider picks a stripe color. Never use a real brand.
- Course: speed comes from power, gradient and braking into tight bends (constant ERG watts slow the rider on climbs), in a bike model that the recorder and the view share. The rider's position follows actual speed, gradient and power: tops when riding easy under 25 km/h, hoods at tempo, aero bars pedalling from 25 km/h, tucked when freewheeling downhill from 45 km/h, seated on the tops from 4 % climbing, out of the saddle for steep efforts, surges and pulling away, and a sprint on the drops from 9 W/kg. Position changes air drag only slightly (about −10 % tucked to +7 % standing). Without a cadence sensor, virtual 50/34 × 11–34 gears set the pedalling cadence (80–100 rpm seated, about 62–82 standing, up to 118 in a sprint), and freewheeling stops the cranks level. The view rides the model every frame and eases toward the recorder's distance, so speed changes smoothly. The course overlay shows no position or gear text. The road is smooth, plain asphalt, with signs only for the lap, the climb and the summit. After 3 seconds without power the rider brakes to a stop, or after 10 on a descent steeper than 2 %. Then, or when the ride is paused, they get off, lean the bike on a roadside post and wait. When power returns they get back on and ride away. Reduced motion draws one still frame a second.
- Course scenery: each course is a map of areas and sights by lap distance (`course/lakeside.ts`, `riverside.ts`, `world.ts`), except Drammen. Both sides of the road always have land of their own. Water is a level surface at a fixed height and shows wherever the land goes below it, so it comes and goes as bays, rivers and inlets. A lap has at least ten areas and something new at least every 260 m, and many sights move or react as the rider comes close. Every lap starts over: the same land, trees and sights stand at the same lap distance, and the last area runs into the first without a seam. Lakeside Loop is a fjord village on an autumn evening, with its climb as a race day. Riverside Flats is a summer morning in river farmland. World Tour runs from Lisbon to London by way of Giza, Kyoto, the Golden Gate, Petra, Copenhagen, the Alps, Sydney and Marrakech, each with its own sky, fog and light that fade into the next. Change the scenery, never the elevation, bends or length of a course that has been ridden.
- The Route step shows two rows of routes and a part of the third from 640 px up, and scrolls for the rest, so the session stays in view however many towns there are. It opens at the chosen route. On phones the page scrolls instead.
- Drammen is a real place: a 20 km loop on both sides of the river, drawn at true size from open data (`course/town*.ts`, `course/drammen*.ts`, `public/courses/drammen.json`, `lib/ride/routes/drammen.ts`). Streets, street names, outlines and measured heights of buildings, trees, shoreline and hills come from OpenStreetMap and Kartverket; both are credited under the route choice. Colours, windows and shop fronts are made up in the style of the town, except on the landmarks, which are modelled by hand from photographs. The town loads around the rider in 160 m tiles, in detail within 210 m and as plain blocks out to 1,150 m. The camera follows the street instead of trailing wide, so it never passes through a house. If the map cannot be downloaded, the road can still be ridden.
- Each [real loop](docs/REAL-RIDES.md) lives here, with scenery exported from a mapped area and drawn by the same `course/town*.ts`, so Drammen is the lowest quality allowed. Real places get their tree species, road widths and bridge types from data. House colours come from mapped tags or photographs, with a local palette for unknown colours. Landmarks are modelled from photographs. A place is finished when it is measured against the laser scan and judged against photographs beside Drammen, by the same questions.
- Riding with others is one account choice, **Online** or **Offline**, Offline until chosen. It is offered in first-time setup, Settings and the Route step of ride setup. Going online waits for the name others see; **Show my power** is separate. Offline means no connection, and recording and saving are identical. An Online rider also picks **Ride on my own** (the default, still visible) or **Ride in a group** riding the chosen route; each route shows how many ride it now.
- Joining asks first. The asked rider gets "Kari wants to ride with you" with **Ride together** and **Not now**, counting down from 30 s; the asker sees "Asked Kari" with **Cancel**, then the outcome. A yes moves the asker to that rider at once. The message sits in the ride's own flow, never takes focus or covers controls, and while a modal dialog or the phone's controls sheet is open it shows at the top of the screen inside it, so it can be read, announced and answered there.
- A group stays together whatever each rider's power: only a follower's place on the road moves. Watts, speed, distance, climbing and the saved ride stay the rider's own. The group rides in two staggered files behind its leader, each rider wandering a little, the same on every screen. With company the camera tips down slightly so a rider just behind clears the lower panels. It also follows bends closely, so the rider ahead and yours never hide each other for long. A jump along the road fades through dark; gliding does not.
- The course view lists the rider's group first, then the nearest riders with their gaps, and **Join**. While the list is open its rows never change order; whoever leaves keeps their row, marked gone. Name tags sit over riders within 90 m, group first, and never cover a rider's head or body or another name: a group member's tag moves aside, a stranger's is left out. **Leave group** and **Go offline for this ride** are in the list and in the ride's More menu (the controls sheet on phones), so every view has them. While connecting there is no group and no gaps.
- Riders on the same course can chat, in the course view only: messages of up to 140 characters, which their writer can delete for everyone. Closed, the chat is one input row above the course map and as wide as it (beside the map on phones and on screens under 700 px tall), with new messages above it for 10 s before they fade; Enter or focusing the field opens the history, and Escape, sending or a tap outside closes it. A message also shows for 8 s above its rider’s name when that rider is in the picture. Messages have no boxes, so the course shows through. The chat and the list of riders are neither shown nor downloaded until the rider is connected and someone else rides the course.
- Course roads are one kind of road (`course/road.ts`): the same dark asphalt, white edge lines, dashed yellow centre line and kerb, on the ridden road and on every street around it, so nothing gives the route away. Where streets meet, asphalt opens into asphalt: no kerb, edge line or centre line runs across a junction. An area may choose its kerb colour to match its paving, never the road's.
- Nothing on a course floats. Objects stand on the ground as it is drawn, not on the curve it approximates. A bridge has a girder, piers and open water below, and each end rests on an abutment or a bank. In Drammen, decks that meet share one height and the land rises to each bridge end; this is baked into the map file, so it costs nothing while riding. Things run into the ground instead of stopping at it: the bank rises to a bridge deck and turns to gravel or paving there (`landings` on an area), its rails bend down into the ground, and earth in the colour of the land banks up against buildings (`course/banks.ts`, on its own for any box or tower that stands on open land). A new detail may not make a course heavier: compare draw calls and triangles before and after.
- Course scenery is built per 100 m, a little every frame before it comes into view, as merged meshes: ground, objects and lit things, plus one or two per moving sight. Detail comes from shape and colour, never from textures or effects. Nothing solid stands within 9 m of the road centre on the left, where the camera swings round a stopped rider, or within 7.5 m above it. No kilometre signs, glowing motes or real brands.
- Workout profile blocks name their length and effort at the bottom when it fits: "5m – 300 W" on one line, else on two, else "300 W", else "300", else nothing. A ramp is "150–250 W", a block without watts its zone, a pause only its length. Blocks still to ride follow the intensity change; the current one is bold. Recorded lines stop where time was skipped. Charts under 160 px drop the legend.
- **Data only** gives the room to the numbers: heart rate, three-second power / target (largest) and cadence in matching panels, with the target lane under power. In a workout, one panel holds **Block left**, the block, its progress, the next block and **Block stats**. A free ride has no block panel; **Free ride stats** sits under power. Block and ride figures share one grid, and the profile chart fills the rest. Use subdued profile fills with the current block strongest.
- **Settings** remembers what each view shows on this browser. It is a list of checkboxes, all on until the rider clears one. Keep live power, target, block time and ride controls available. Phones use More controls and data. Keep the profile flexible, allow expanded stats to scroll and keep ride controls reachable.
- The bar's clocks are **Elapsed** and **Workout left**; each view shows **Block left** itself. A free ride shows **Elapsed**, plus **Free ride** once the ride has more than one part. Phones keep the block clock top right with Elapsed and Workout left on one line under the block progress.
- A failure inside a view stays in the stage (**Try again**, **Turn off**); the ride keeps recording.

## Feature contracts (carried from main)

### Athlete Workouts

Keep **Public library**, **My workouts** and **Community** together in a
keyboard-operable tablist with counts and 44px minimum touch targets. Describe
the active collection in one line. Default to **Public library**.

Every workout is a ride, so Workouts has no sport control and cards and detail
pages carry no sport badge. Older links with a `sport` parameter open the same
list.

All three tabs share one query (`useCollectionQuery`) and toolbar
(`CollectionControls`). Keep search, Filters and the current sort order together
with New workout at the right. On phones give search its own row above the
Filters icon, sort menu and square **+**. The Filters badge counts only active
chips available on this tab. Show the order once, on the sort button.

Apply filters immediately. Pair the polite live count or “No workouts match”
with **Clear filters** in a fixed-height dialog footer. Disable Clear when no
chips are active. Keep search, sort and hidden filters when clearing. Close
with the X, Escape or a click outside. Search, filters and sort survive Back,
reload and tab switches through the URL. Library-only filters (focus, level,
tags) skip saved workouts.

Show **New workout** across collections. Catalog cards open a read-only detail page and offer
**Customize** in their More options menu. On detail pages keep **Ride now** visible and **Customize** in
More options. Catalog detail links opened from Workouts return to its
Public library tab.

Hide the list header and tabs while the creator is open. On phones also hide workspace navigation. **Customize** opens an unsaved version of a built-in or Community workout. Show the source name and say that Save adds the version to My workouts.
Workouts are one concept. All three tabs share the `WorkoutCard` grid (the same
%FTP or zone profile, meta line, TSS, and IF where efforts have power targets), the search, Filters and sort
toolbar, and the count row. Every card opens a detail page rendered by the
shared `WorkoutDetail` layout: public at `/athlete/library/<slug>`, saved at
`/athlete/workouts/<id>`. Align Ride now and More options to the right of
the title group, level with its badges. On phones, give Ride now the remaining
width beside the other actions below the badges. Show the expanded block count
with efforts and work time in one quiet line in the Blocks header.
Below the header it runs: Intensity profile, the
headline stat tiles (always visible; tags are not shown), Blocks with Time in
zone beside it from `xl`. Built-in workouts show one sentence under the title.
Their blocks carry no riding advice ("Stay conversational", "Loose grip"); the
zone name says how hard, and a block note holds only a cadence target ("85–95 rpm").
Saved and Community workouts show any additional text under Notes.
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
  placeholder, a neutral ink line marks the drop spot and a pill names it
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
a destructive confirmation with **Keep ride** focused first. Finishing a ride
offers only **Cancel** and **Finish and save**, and the finished screen has no
Discard; unsaved rides are discarded from Ride. Show checkpoint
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

Show the workout overview, prescribed blocks and description with a start
action when available. Open recorded activities on the measured review and
show an existing result note when present.
A saved ride with recorded data puts **Post to Strava** (secondary) in the
header. Until uploaded, review shows a connected rider **Not uploaded to
Strava**. Once posted it reads **Posted to Strava** with a **View on Strava**
link. The post sheet
shows editable Title and Description, with **Not now** and **Post to Strava**;
the suggested description opens with “🚴 rode with temporide.app”,
then effort power, load and heart rate, never times or completion;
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

`/athlete/activity` (**My activities**) lists rides recorded in Tempo.
The name filter searches the saved ride title and every workout ridden.
Search and sort stay in the URL. Totals cover all matches. Sort the full
history before pagination by newest (default), oldest, duration, TSS or
distance, with unknown values last. Group only date sorts by month.
Remember Cards or List per browser. List rows align metrics across months
and use two lines on phones. Cards show the title, date, duration and a power or heart-rate
trace where available. A card shows a **Posted to Strava** link once posted,
and until then **Not uploaded to Strava** for a rider with Strava connected.
The footer shows distance, average power or heart
rate and TSS when available.

### Welcome and ride setup

The signed-out welcome uses Night Instrument colors and the Tempo ridge
as a canvas field. Create account and Sign in are available on first paint.
Reduced motion shows a still frame.

New riders can set cycling FTP or skip it. The slider starts at 200 W.
The setup previews show a short block change and pause in hidden tabs.

### Ride home

Lead with **Start a ride** and two opaque choices over subdued terrain.
Pair **Free ride** with a mountain profile and **Workouts** with interval
bars in zone colours. Keep the artwork clear of the labels and honour
reduced motion. Use **Start free ride** and **Browse workouts** as the
two main actions, both filled with semibold labels, one per card. Keep
interrupted ride recovery above both choices.

Put the setup guide below the cards. Its three chips link to focused Trainer,
FTP and Strava pages. Complete Trainer from a successful pairing on this
device, FTP from the Profile value and Strava from the connection. Hide the
guide once all three are complete. Setup pages use the same terrain, one
focused panel and the relevant primary action. Keep a way to skip a step and
close the flow. Mark Trainer as optional in the step label. Use the official
Connect with Strava assets in the two themes.
When the browser can't pair a trainer, say why in one row below the setup
guide, with **Download the desktop app** at its right edge (below the text on
phone widths). It asks before downloading the installer for the rider's system.
The account menu links to the download page, grouped with Send feedback under a
hairline divider. Hide both in the desktop app and on
phones and tablets.
Floor motion follows scroll and stays still with reduced motion.

On desktop, fill the sheet below the hero with complete recent rides that fit
without scrolling. On narrow screens, show up to three in normal flow. When
more rides are available, end the list with a quiet **See all 42 activities**
link using the actual count. Show the recorded trace and available measurements.
The full row highlights on hover and
opens the ride review. Connected riders see independent Strava actions, with
**On Strava** as a compact secondary link that opens a new tab.
Put recovery at the top of the hero. Both ride buttons keep the primary
treatment while it shows.
