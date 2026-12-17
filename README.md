<h1 align="center">Family Hub Card</h1>

<p align="center">
  <strong>Everyone's day on one screen, and the chores nobody can claim they forgot.</strong><br>
  A Home Assistant Lovelace card for the wall tablet in your kitchen.
</p>

<p align="center">
  <a href="https://github.com/hacs/default"><img src="https://img.shields.io/badge/HACS-Default-41BDF5.svg" alt="HACS Default"></a>
  <a href="https://github.com/tempus2016/family-hub-card/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License"></a>
  <img src="https://img.shields.io/badge/Home%20Assistant-2024.1+-blue" alt="HA Version">
  <a href="https://github.com/tempus2016/family-hub-card/releases"><img src="https://img.shields.io/github/v/release/tempus2016/family-hub-card" alt="Latest Release"></a>
  <a href="https://github.com/tempus2016/family-hub-card/releases"><img src="https://img.shields.io/github/downloads/tempus2016/family-hub-card/total" alt="Downloads"></a>
</p>

<p align="center">
  <a href="https://github.com/tempus2016/family-hub-card/actions/workflows/validate.yml"><img src="https://github.com/tempus2016/family-hub-card/actions/workflows/validate.yml/badge.svg" alt="HACS Validation"></a>
  <a href="https://github.com/tempus2016/family-hub-card/actions/workflows/tests.yml"><img src="https://github.com/tempus2016/family-hub-card/actions/workflows/tests.yml/badge.svg" alt="Lint &amp; Test"></a>
</p>

---

A Home Assistant Lovelace card that turns a wall-mounted tablet into a
Skylight-style family hub: one card, a rail of screens, a serif-and-sans look
with a pastel tint per person, and everything tappable at child height.

Works with any `calendar.*` and `todo.*` entities. No cloud, no account.
[TaskMate](https://github.com/tempus2016/taskmate) is supported as an enhanced
backend for points, approvals, icons and rewards.

![Family Hub Card schedule view on a wall tablet](images/schedule-tablet.png)

### Today

The first screen on the rail is a glance before leaving the house: for each
person, what they are doing now or next ("In 48 min · School"), what comes
after, any all-day events and how many chores are left; beside them, today's
meals and the next few things coming up this week. Tap a person to open their
Tasks. Set `home: today` to make it the screen the card opens on.

### Calendar

Six views behind one picker. **Schedule** is seven columns of stacked event
cards, each in its owner's tint with a small avatar, and a tick box on any
event that is also a chore. **Week** is a timed grid with an hour gutter and
cards sized by duration. **Month** is six weeks of chips; tap a day to open it.
**Day** is one day's cards with a now-line. A shared family calendar shows once
in a neutral colour, and a meals calendar shows as a pill at the top of each
day. Tap an event for its full time, location and description. Multi-day
events, such as a school holiday or an overnight shift, show on every day they
cover.

Two more views: **3 days** is the schedule cut to today and the next two days,
with wider cards, and **Agenda** is the next two weeks as a plain list that
skips empty days. Swipe left or right to page any view, as the arrows do.

Each day heading can carry the daily forecast from `header.weather` and
**day badges**: bin day from a sensor, an inset day from a school calendar.
Events get a small icon from words in their title (football, dentist, swim,
in English, Portuguese and German), and birthdays get a cake and a warmer
card. When two events overlap for the same person, or need two people in two
different places at once, both cards get a red edge and the day shows a clash
chip. **Countdowns** sit above the schedule and on the Today screen.

```yaml
day_badges:
  - entity: sensor.bin_collection
    name: Bins
    icon: mdi:delete
  - entity: calendar.school_holidays
    icon: mdi:school
countdowns:
  - name: Christmas
    date: 12-25
    icon: mdi:pine-tree
  - name: Lanzarote
    date: 2027-04-02
    icon: mdi:airplane
  - entity: calendar.birthdays
event_icons:
  band: mdi:trumpet
```

**Adding and changing events.** The + button takes one typed line, such as
"Dentist Friday 9:30 for Ana at Inverness", and shows what it understood
before adding it to that person's calendar. It reads today, tomorrow,
weekdays, dates like `24/12` or `3 Jan`, times like `4pm` or `17:30-19:00`,
"for <name>" and "at <place>", in English, Portuguese and German, all on the
tablet. A plain `5` or `5:30` means the afternoon. "Edit details" opens the
full form instead. Tap an event, then Edit or Delete, to change its title,
date (to move it), times, place, driver or notes, or to remove it. Both
buttons appear only when the calendar supports them (Local Calendar,
CalDAV and Google do; TaskMate's calendars do not). A repeating event
changes for that day only.

**Leave by and drivers.** With `leave_by` set, an event with a place shows
when to leave and who is driving. Tap "No driver yet" to pick one. The
driver is saved in the event's description as a `Driver: Name` line, so
other calendar apps show it too.

```yaml
leave_by:
  default: 15
  places:
    Astro pitch: 20
    Leisure centre: sensor.waze_leisure_centre
```

![Week view](images/week-tablet.png)

![Month view in dark mode](images/month-dark-tablet.png)

### Tasks

One tinted column per person: avatar, name, a progress pill and a stars pill,
four rings for Morning, Afternoon, Evening and Chores, then hero tiles with the
chore's icon, name, stars and a round tick. Done tiles go a stronger tint.
With TaskMate, each column also shows the child's streak and seven dots for
the days this week they got something done. Ticking the last chore of the
day brings up an "All done" card, with a short burst of confetti the moment it
happens, and optional sounds (Settings → Sounds, or `sound: true`) for each
tick and for finishing.

TaskMate chores that need more than a tick open a sheet instead: a stepper for
a count ("How many pages?"), a text box for an open-ended chore, the tablet's
camera for a photo chore, or a photo and a note together. The sheet submits
through TaskMate's own `complete_chore`, so approval rules apply as usual.
Timed chores open TaskMate's stopwatch: Start, Pause, Resume and Finish, with
the points earned so far. The timer runs in TaskMate, so it keeps going while
the tablet sleeps and shows on the tile as "running · 4:12".
This works for children who are not linked to their own Home Assistant
account, the same rule TaskMate's kiosk card follows.

Tap a period ring (Morning, Afternoon, Evening, Chores) to start a routine:
the open chores in that period fill the screen one at a time, with a big
icon, "Step 2 of 5", and Done, Skip and Back buttons. Done goes through the
same undo window as a tick, and a chore that needs a photo or a note opens its
sheet as usual. Good for the morning rush, when "do your list" is too much.

TaskMate's bounty board shows as **Up for grabs** above the columns: one-off
jobs with their stars. Tap a job, then the child who wants it, and the card
calls `taskmate.claim_bounty`; a claimed job shows "Ben's got it". The card
finds `sensor.taskmate_bounties` when `taskmate_chores` is set, or set
`taskmate_bounties`.

**Whose turn.** `rotations` lists jobs that pass round the family, and the
card works out whose turn it is from the date, so every tablet agrees and
nothing is stored. It shows on Tasks and in a box on Today, with who is next:

```yaml
rotations:
  - name: Feed the cat
    people: [Ben, Malia, Vaiha]
    icon: mdi:cat
  - name: Bins out
    people: [Ben, Malia]
    every: week            # day (default) or week
    start: 2026-01-05      # the first person's first turn; weekly turns change on this weekday
```

Chores waiting for a parent show as a "Waiting for a parent · 2" button above
the columns. It opens the waiting pile with each chore's photo and note, and
Approve or Redo for each. TaskMate only lets a parent approve, so the tablet
has to be signed in to Home Assistant as an admin or as a user listed as a
TaskMate parent; anyone else sees a message saying so. The card finds
TaskMate's `sensor.taskmate_pending_approvals` by itself when `taskmate_chores`
is set, or set `taskmate_approvals`.

![Tasks board](images/tasks-tablet.png)

On a phone the rail becomes a bottom bar and the columns stack:

<img src="images/tasks-phone.png" alt="Tasks board at phone width" width="360">

### Meals

With `meals_calendar` set, a Meals screen shows the week's breakfasts,
lunches and dinners. Tap an empty slot to type a meal or pick a favourite in
one tap; tap a meal to remove it or send its ingredients to the shopping
list. Meals are ordinary events on the meals calendar: a slot is read from
the event's time (before 11:00 breakfast, before 16:00 lunch, otherwise
dinner; all-day counts as dinner) or a `Lunch:` style prefix, and new meals
are written at 08:00, 12:30 or 18:00. Ingredients are the lines of the
event's description. Favourites are your `meal_favourites` followed by the
meals planned most often in the visible week.

```yaml
meals_calendar: calendar.meals
meal_slots: [lunch, dinner]
meal_favourites: [Spag bol, Curry, Stir fry]
shopping_list: todo.shopping_list
```

### Lists

A Lists screen with one tab per list, shown when any of `notes`,
`family_jobs` or `lists` is set. All three are ordinary `todo.*` lists
(Local To-do works well), so a phone or an automation can add to them too.

- **Notes** is a board of sticky notes in the writer's colour. Pick who it is
  from and, optionally, "Just today": the note's due date is set to today and
  it disappears tomorrow. Tap a note to remove it.
- **Family jobs** are things anyone can do once. Ticking one asks who did it
  and shows "Ben · 07:20" beside it, saved in the item's description. With
  `reset_daily: true` jobs done on an earlier day open again each morning.
- **Lists** (shopping, packing, anything) have big tick targets, an add box,
  done items at the bottom and "Clear done".

```yaml
notes: todo.notes
family_jobs:
  entity: todo.family_jobs
  reset_daily: true
lists:
  - todo.shopping_list
  - entity: todo.packing
    name: Holiday packing
    icon: mdi:bag-suitcase-outline
```

**Family vote.** `vote: todo.family_vote` adds a Family vote tab to Lists.
Ask a question with two to six choices; each person taps their name, then
their choice, and their avatar lands on it. Tapping another choice moves the
vote, tapping the same one takes it back, and the leader is shaded. Starting
a new vote or ending one asks for the parent PIN when one is set. The vote
lives in an ordinary to-do list (the question is the item starting with
`Q:`, the voters ride in each choice's description), so it shows on every
tablet and can be started from a phone. Use a Local To-do list: it needs to
support descriptions.

### House

With `buttons` set, a House screen shows who is home and large buttons for
the scenes, scripts and switches the family uses at the door. Scenes and
scripts run, buttons press, locks lock or unlock, anything else toggles and
lights up while on. Each person with a `person` entity shows home, away or
the zone they are in, here, on the Today screen and as a dot on their header
avatar.

The header can also carry **status chips**, each shown only while its
condition is true, a **banner** for the thing nobody may miss (dismissed per
device until it changes), and **kitchen timers** on `timer.*` helpers that
keep running while the tablet sleeps.

```yaml
buttons:
  - scene.leaving
  - script.bedtime
  - entity: light.kitchen
    name: Kitchen lights
header:
  chips:
    - entity: binary_sensor.washing_done
      label: Washing finished
      icon: mdi:washing-machine
    - entity: lock.back_door
      state: unlocked
      label: Back door unlocked
    - entity: sensor.car_battery
      above: 0
      label: Car charging {state}{unit}
  banner:
    entity: input_text.family_notice
    icon: mdi:alert-circle-outline
timers:
  entities: [timer.kitchen_1, timer.kitchen_2]
  presets:
    - name: Pasta
      minutes: 10
    - name: Screen time
      minutes: 30
```

A chip with no condition shows while its entity is in any state other than
off, closed, locked, idle, unknown and the like. `state` and `not_state` take
one value or a list; `above` and `below` compare numbers. Labels can use
`{state}`, `{unit}` and `{name}`.

### Rewards

TaskMate's catalogue for each child, with their balance against every cost.
Redeem asks for a second tap, then files a claim for a parent to approve.

"Make it my goal" pins one reward per child on that device. The Rewards
screen then leads with a ring showing how far they are, the stars to go and
roughly how many days at the last week's pace; their Tasks column shows a
thin goal bar under the name. Below the catalogue, **This week** lists each
child's chores done and stars earned since the start of the week, and who
has the longest streak; on Sunday evenings the same summary appears on the
Today screen. `week_review: false` turns it off.

`star_value` turns stars into money for older children, shown beside every
balance (display only, nothing is tracked). The currency is Home Assistant's
unless `currency` says otherwise.

```yaml
star_value: 0.01
currency: GBP
```

### Settings

Theme, night theme, type, corners, text size and colour strength, plus home
screen, calendar view and hide-completed, stored per device so the wall tablet
can stay dark and open on Tasks while your phone does something else.

**Parent PIN.** Settings → Parent PIN sets a 4 to 8 digit PIN on that device.
Once set, the tablet asks for it before opening Settings, adding or changing
an event, and opening the approvals pile, and stays unlocked for two minutes
after. It keeps small children out of the parent controls; it is not a
password, since anyone who can edit the dashboard or clear the browser's
storage can get past it. Only a salted hash is stored, on that device alone.

### Themes

Ten built-in themes: **Skylight** and **Skylight Dark** (the original look),
**Paper**, **Fjord**, **Forest**, **Candy**, **Chalkboard**, **Sunset**,
**Midnight** (true black for a tablet that stays on at night) and **High
contrast**. `theme: auto` follows Home Assistant's light or dark mode, and
`theme: ha` borrows the colours of your dashboard's own Home Assistant theme.

A night theme takes over from sunset to sunrise (from `sun.sun`), or between
`night_start` and `night_end`. Type pairing, corner shape, text size and how
strongly each person's colour shows are separate choices, and `palette` picks
the colours people get when they have no `color` of their own, including a
colour-blind safe set.

The card follows the Home Assistant profile for language (English,
Portuguese, German, French, Spanish, Dutch and Italian) and 12- or 24-hour
time. Typing an event in one line and the automatic event icons understand
English, Portuguese and German. Avatars come from the person's photo,
a picture URL, or TaskMate's avatar. Fonts are Lora and Outfit (SIL OFL),
embedded in the bundle.

While the first fetch runs, Today, Calendar and Tasks show grey placeholder
tiles in the screen's shape. When Home Assistant drops off the network the
board stays up with a line saying "Offline · showing the board from 07:40";
when only some calendars fail it says so the same way.

### Rail, my view and strip layout

`screens` picks which screens the rail shows and in what order; Settings is
always last. Listing a screen that has nothing to show (Meals without
`meals_calendar`, say) is an error that says what it needs.

```yaml
screens: [today, tasks, calendar, meals]   # Rewards and House hidden
```

**My view.** Give a person `user:` (their Home Assistant user name or id) and,
when that user opens the dashboard on their phone, their column, card and
events come first and Today greets them by name. The wall tablet's own login
matches nobody, so it keeps the family view. `my_view: false` turns it off.

**Strip.** `layout: strip` drops the rail, header and screens for one compact
row per person: who they are, what is on now or next, and their chores done.
It fits a phone dashboard beside other cards.

### Wallpaper and photo frame

`wallpaper` puts a picture or gradient behind the board, with the rail and
background turned to frosted glass so the panels stay readable. It takes a
picture URL (`/local/garden.jpg`), a CSS gradient, an `image.*` or `camera.*`
entity, or a `media-source://` picture from your Media folder.

`ambient` turns the tablet into a photo frame after a quiet spell: a slow
cross-fading slideshow with the clock, the date and weather, what is on now,
what is next, dinner, and how many chores each child has left. Swipe left or
right on the frame to go to the next or previous photo; a tap anywhere still
brings the board back on its home screen (the tap never lands on a button
underneath). A photo that will not load is skipped. A dim window lowers the frame's brightness overnight so a
hallway tablet does not light the house.

```yaml
wallpaper: linear-gradient(160deg, #2b3a55, #c98b6b)
ambient:
  after: 300                                     # seconds without a touch (30 or more)
  photos: media-source://media_source/local/family   # a Media folder, a URL, an image.* entity, or a list of them
  interval: 30                                   # seconds per photo
  shuffle: true                                  # a fresh random order each time, no repeats until all have shown
  fit: filled                                    # cover (fill the screen, may crop), contain or filled
  dim_start: "22:00"
  dim_end: "06:30"
  dim: 0.25                                      # brightness while dimmed, 0 to 1
```

`ambient: true` uses the defaults with no photos (a dark backdrop). A Media
folder is listed once every half hour (its top level only), and each picture's
signed address is fetched just before it shows. `fit: filled` shows the whole
photo over a blurred, darkened copy of itself, so portrait photos on a
landscape tablet are never cropped and never get plain bars.

### Styling

Every colour, font and corner is a `--fh-*` variable. `variables` sets them
over whichever theme is showing (with or without the `--fh-` prefix):

| Variable | What it paints |
|---|---|
| `--fh-page`, `--fh-surface`, `--fh-rail`, `--fh-pill` | Background, panels and boxes, the side rail, buttons and pills |
| `--fh-text`, `--fh-text-2`, `--fh-text-3`, `--fh-line` | Text, quieter text, labels, dividers |
| `--fh-fab`, `--fh-today`, `--fh-star`, `--fh-ok`, `--fh-now` | The add button, today's marker and warnings, stars, done, the now-line |
| `--fh-serif`, `--fh-sans` | Heading and body fonts |
| `--fh-radius`, `--fh-radius-s`, `--fh-round` | Corner radius of panels, tiles and pills |
| `--fh-zoom` | Overall text size (1 is normal) |

`style` adds your own CSS inside the card. These parts are there to aim at:
`rail`, `header`, `chips`, `banner`, `screen`, `fab`, and on the screens
`person-card` and `side-box` (Today), `column` and `tile` (Tasks), `event`
and `all-day` (Calendar). From outside the card, `family-hub-card::part(tile)`
works too.

```yaml
variables:
  fab: "#2f7d5b"
  radius: 6px
style: |
  family-hub-tasks-screen::part(tile) { min-height: 120px; }
  .rail { border-right: 1px solid var(--fh-line); }
```

The visual editor has a **Tablet** / **Phone** preview at the top: a live
copy of the card at that width with the themes as swatches beside it.

## Install

Family Hub Card is in the default HACS store — no custom repository needed.

[![Open your Home Assistant instance and open this repository inside HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=tempus2016&repository=family-hub-card&category=plugin)

Or search HACS for **Family Hub Card** and click **Download**. Then add the
resource if your instance does not do it automatically — type **JavaScript
Module**, not JavaScript file.

Full instructions, including manual install: [Installation](https://github.com/tempus2016/family-hub-card/wiki/Installation).

## Configuration

```yaml
type: custom:family-hub-card
family_name: Smith Family
home: calendar
calendar_view: schedule
theme: auto
refresh_interval: 300
chore_filter: today
confirm_window: 3
header:
  clock: true
  weather: weather.home
  subtitle: sensor.bin_collection
shared_calendars: [calendar.family]
meals_calendar: calendar.meals
taskmate_chores: sensor.taskmate_chores
taskmate_rewards: sensor.taskmate_rewards
people:
  - name: Ana
    color: "#4A9EFF"
    calendars: [calendar.ana_work]
    todo: todo.ana_chores
    person: person.ana
```

| Option | Default | Notes |
|---|---|---|
| `theme` | `auto` | `auto` follows Home Assistant's dark mode. `ha` uses your Home Assistant theme's colours. Or pin one: `light`, `dark`, `paper`, `fjord`, `forest`, `candy`, `chalkboard`, `sunset`, `midnight`, `high_contrast` |
| `night_theme` | — | A theme used at night, e.g. `midnight` |
| `night_start` / `night_end` | — | `HH:MM` window for the night theme. Without them, night is sunset to sunrise from `sun.sun` |
| `font` | `classic` | `classic` (serif titles), `friendly` (all rounded sans), `bookish` (all serif), `system` |
| `corners` | `round` | `square`, `soft`, `round`, `bubbly` |
| `text_size` | `normal` | `small`, `normal`, `large`, `huge`. Scales the whole card for reading across a room |
| `tint` | `normal` | How strongly each person's colour fills their tiles: `soft`, `normal`, `bold` |
| `palette` | `default` | Colours for people without a `color`: `default`, `earth`, `bright`, `pastel`, `colourblind` |
| `family_name` | — | Header title. Shows today's date when empty |
| `home` | `calendar` | Screen the card opens on and returns to: `today`, `calendar`, `tasks`, `meals`, `lists`, `house`, `rewards` |
| `calendar_view` | `schedule` | `schedule`, `three`, `week`, `month`, `day` or `agenda`. (Legacy `view:` still works: agenda→day, columns→schedule) |
| `return_to_today` | `120` | Seconds idle before the card snaps back to the home screen and today. `0` disables |
| `refresh_interval` | `300` | Seconds; minimum 60. One HTTP call per calendar per refresh |
| `chore_filter` | `today` | `today` = overdue, due today and undated. `all` = everything |
| `inline_chores` | `true` | Put a tick box on a calendar event that matches a chore. `false` keeps the calendar plain |
| `hide_completed` | `false` | Hide done tiles on the Tasks screen by default |
| `confirm_window` | `3` | Seconds to undo a tick before it is sent. `0` completes immediately |
| `week_start` | `monday` | `monday`, `sunday`, or `today` for a rolling seven days |
| `max_completed` | `3` | How many completed items from a stock to-do list stay visible, struck through. `0` hides them |
| `shared_calendars` | — | Calendars for the whole family. Shown once as a neutral "Family" row; `shared_name` and `shared_color` rename and recolour it |
| `taskmate_chores` | — | TaskMate's chores sensor: completed-today rows, approval state, chore icons, stars and which chores need a note, photo or count |
| `taskmate_activity` | `sensor.taskmate_activity` | TaskMate's activity sensor, for the week dots. Found automatically when `taskmate_chores` is set |
| `sound` | `false` | A short sound on each tick and when a column is all done. Also a per-device setting |
| `variables` | — | Theme tokens over any theme, e.g. `{ fab: "#2f7d5b" }`. See Styling |
| `style` | — | Your own CSS inside the card; see Styling for the part names |
| `screens` | all that apply | Which screens the rail shows, in order: `today`, `calendar`, `tasks`, `meals`, `lists`, `house`, `rewards`. Settings is always last |
| `layout` | `full` | `strip` for one compact row per person, no rail |
| `my_view` | `true` | Put the signed-in person first when a person's `user:` matches the Home Assistant login |
| `vote` | — | A to-do list for the family vote on Lists. A `todo.*` entity or `{ entity, name }` |
| `wallpaper` | — | A picture URL, gradient, `image.*`/`camera.*` entity or `media-source://` picture behind the board. See Wallpaper and photo frame |
| `ambient` | — | Photo frame after a quiet spell: `after`, `photos`, `interval`, `shuffle`, `fit`, `dim_start`, `dim_end`, `dim`. Swipe for the next or previous photo, tap for the board |
| `taskmate_bounties` | `sensor.taskmate_bounties` | TaskMate's bounty sensor, for Up for grabs on Tasks. Found automatically when `taskmate_chores` is set |
| `rotations` | — | Jobs that pass round the family: `name`, `people`, `every` (day or week), `start`, `icon`. See Tasks |
| `taskmate_approvals` | `sensor.taskmate_pending_approvals` | TaskMate's pending approvals sensor, for the waiting pile on Tasks. Found automatically when `taskmate_chores` is set |
| `taskmate_rewards` | — | TaskMate's rewards sensor. Adds the Rewards screen |
| `meals_calendar` | — | A calendar whose events show as a meal pill at the top of each day, and the Meals screen |
| `meal_slots` | all three | Which of `breakfast`, `lunch`, `dinner` the Meals screen shows |
| `meal_favourites` | — | Meals offered as one-tap picks when planning |
| `notes` | — | A `todo.*` list shown as a notes board on the Lists screen |
| `family_jobs` | — | A `todo.*` list of shared jobs that record who did them. `{ entity, reset_daily: true }` reopens them each day |
| `lists` | — | More `todo.*` lists for the Lists screen: an entity, or `{ entity, name, icon }` |
| `buttons` | — | Entities for the House screen: an entity, or `{ entity, name, icon, color }` |
| `header.chips` | — | Status chips shown while their condition holds: `{ entity, state, not_state, above, below, label, icon, color }` |
| `header.banner` | — | One dismissible notice, same keys as a chip. Without `label` an `input_text` or sensor shows its state |
| `timers` | — | `timer.*` helpers for kitchen timers: a list, or `{ entities, presets }` with presets as minutes or `{ name, minutes }` |
| `star_value` | — | Money per star, shown beside balances. Display only |
| `currency` | HA's | Three-letter currency code for `star_value` |
| `week_review` | `true` | The "This week" summary on Rewards, and on Today on Sunday evenings |
| `shopping_list` | — | A `todo.*` list that "Add ingredients to shopping" writes to |
| `day_badges` | — | Entities shown as chips under a day's heading. A calendar shows each event on the days it covers; any other entity shows on the date its state names |
| `countdowns` | — | Days to go: `name` + `date` (`2026-12-25`, or `12-25` for every year), an entity whose state is a date, or a calendar (its next two events). Up to four show |
| `leave_by` | — | Travel minutes for events with a place: a number, or `default` plus `places` (each place maps to minutes or a travel-time `sensor.*`, matched when the event's location contains it) |
| `event_icons` | `true` | Icons from words in event titles. `false` turns them off; a map of `word: icon` adds your own |
| `people[].points` | — | A points sensor, shown as a balance beside the person, with their streak when TaskMate reports one |
| `people[].person` | — | A `person.*` entity whose photo becomes the avatar |
| `people[].picture` | — | A picture URL for the avatar, overriding everything else |
| `people[].user` | — | The Home Assistant user (name or id) who is this person, for my view |

Overdue chores are marked in red.

Each person needs `calendars`, `todo`, or both. Every option, including the
per-person keys and the validation rules:
[Configuration](https://github.com/tempus2016/family-hub-card/wiki/Configuration).

## Chores

Chores come from one `todo.*` list per person. Any to-do list works — Home
Assistant's built-in Local To-do, Google Tasks, or anything else exposing a
`todo` entity.

[TaskMate](https://github.com/tempus2016/taskmate) is supported as an enhanced
backend: it already exposes one to-do list per child, so point `todo:` at it and
optionally add `points:` to show balances. Set `taskmate_chores:` to also show
what has been completed today, including chores waiting on a parent's approval.

Note that completed-today rows need **both** `points:` and `taskmate_chores:` —
the card matches completions to a person using the `child_id` attribute on the
points sensor. See
[TaskMate Integration](https://github.com/tempus2016/family-hub-card/wiki/TaskMate-Integration).

## Development

```bash
npm install
npm test          # vitest
npm run lint      # eslint
npm run build     # rollup → dist/family-hub-card.js
python3 scripts/build-fonts.py   # only after changing assets/fonts/
```

`dist/family-hub-card.js` is committed because HACS serves it straight from the
repo, so **run `npm run build` and commit the result whenever you change
`src/`** — CI fails the build if the committed bundle doesn't match a fresh one.

Verified against a local Home Assistant instance at tablet and phone widths.

See [CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a PR, and
[Development](https://github.com/tempus2016/family-hub-card/wiki/Development)
for the design constraints behind the code.

## Links

- [Documentation wiki](https://github.com/tempus2016/family-hub-card/wiki)
- [Report a bug or request a feature](https://github.com/tempus2016/family-hub-card/issues/new/choose)
- [Discussions](https://github.com/tempus2016/family-hub-card/discussions)
- [Security policy](.github/SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## Licence

[MIT](LICENSE)
