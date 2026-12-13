# Pure Fit tracker (Angular)

A 30-week workout log built on the Pure Bodybuilding spreadsheets:

| Weeks | Level | Program |
| --- | --- | --- |
| 1–10 | Beginner | Full Body |
| 11–20 | Intermediate | Upper / Lower |
| 21–30 | Advanced | Push / Pull / Legs |

## Run it on your laptop

Needs Node 22.22+ or 24 (see `.nvmrc`):

```bash
nvm use            # Node 24
npm install
npm start          # opens on http://localhost:4200
```

Then open **Setup** and load the three `.xlsx` files. Your logs are saved in that browser (localStorage key `pure-fit-cache-v1`).

## Build

```bash
npx ng build       # output in dist/pure-fit/browser
```

## How the code is organised

```
src/app/
  core/
    model.ts            data shapes (Program, Week, Day, Exercise, SessionLog…) + the 3 phases
    parser.ts           reads one spreadsheet (SheetJS) into a Program, incl. demo video links
    storage.service.ts  key/value store on localStorage (debounced writes)
    store.service.ts    app state with signals: programs, 30-week path, logs, history, settings
    ui.service.ts       which screen is showing, open session, rest timer, playing video
  views/
    today.*     what to do today (next unfinished day on the path)
    demo-video.ts  in-app YouTube player (one video at a time)
    workout.*   the log: demo video, sets × reps, effort, rest, kg/reps boxes, Done ticks
    plan.*      all 30 weeks, tap any day
    progress.*  bodyweight + strength history per exercise
    guide.*     plain-words explanation, weak point picker, program notes and warm-up
    setup.*     load spreadsheets, logs as text, backup/reset
```

Notes for reading the code:

- Everything uses **standalone components** and **signals** (`signal`, `computed`), with no NgModules, no zone.js and no router. Screens switch with a `view` signal in `UiService`.
- `StoreService.next` is a `computed` that finds the first day on the path that isn't done or skipped. That's how **Today** knows what to show.
- A day counts as done only when you press **Finish workout**. A set counts as done only when you tick it. Opening a demo video changes nothing.
- SheetJS (`xlsx`) is loaded with `import('xlsx')` only when you load files, so the app starts fast.
