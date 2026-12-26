# Chillara 2

A private money app that runs in your browser. It shows what is left this month as liquid in an orb, what is safe to spend per day, and where the money goes.

**Open it:** https://gvvndd2.github.io/chillara-2/

- Log an expense by typing `250 lunch cash`
- Budgets with warnings at 80% and 100%, bills with yearly cost, savings goals, a 24-hour wait list, friends' balances
- Spending calendar, what-if sliders, weekly review, monthly recap, badges
- Light and dark, 4 accent colours, sound, vibration and animation settings
- Works offline and installs on a phone from the browser menu

## Your data
Entries stay in your browser on your device and are never sent anywhere. Phone and laptop keep separate entries. Clearing the browser's site data deletes them, so save a backup from Settings now and then.

This repository holds only the app, never anyone's entries. Do not upload backup or CSV files here.

## Code
Plain JavaScript with no packages. The files at the top are the built app, and `source/` is what they are built from.

| File in `source/src` | What it does |
|---|---|
| `core.js` | every calculation, in whole paise so there are no rounding errors |
| `io.js` | backup, CSV, Money Manager and calendar files |
| `store.js` | saving and undo |
| `fx.js` | the orb, sounds, animations |
| `home.js` `entry.js` `plan.js` `insights.js` `prefs.js` | the screens |

Build with `node build.mjs` inside `source/`, then copy `dist/app/` to the top. Test the calculations with `node test/unit.mjs`.

Font: Mona Sans (subset, renamed), SIL Open Font License, in `FONT-LICENSE.txt`.
