# Chillara 2

A private money app that runs in your browser. It shows what is left this month as liquid in an orb, what is safe to spend per day, and where the money goes.

**Open it:** https://chillara-app.github.io/ (the old address, gvvndd2.github.io/chillara-2, shows the page in `source/moved/`, served from the `moved` branch)

- **Offline assistant:** type `lunch 120, auto 60 and lent rahul 200` and it logs all three. Ask `how much on food last week?` or `can I afford 1500 shoes?` and it answers from your entries
- **Times:** today's entries get the time by themselves. Change it, clear it, or type `chai 15 at 5:30 pm`
- Budgets with warnings at 80% and 100%, bills with yearly cost, savings goals, a 24-hour wait list, a People tab: loans, small amounts that may come back, and what you spend on family, with every entry behind each name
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
| `ai.js` | the offline assistant: reads sentences, guesses categories, answers questions |
| `io.js` | backup, CSV, Money Manager and calendar files |
| `store.js` | saving and undo |
| `fx.js` | the orb, sounds, animations |
| `home.js` `entry.js` `plan.js` `insights.js` `prefs.js` | the screens |

Build with `node build.mjs` inside `source/`, then copy `dist/app/` to the top. Test the calculations with `node test/unit.mjs`. `node test/audit.mjs` and `python3 test/audit.py` check every fault an audit found: each one fails on the version before the fix.

## How the assistant works
No internet and no language model. Rules find amounts, dates, people and payment methods in a sentence. A naive Bayes classifier picks the category from a starter word list plus your own entries, and forgives spelling mistakes. Correcting a category teaches it. Questions are matched to the same sums the rest of the app uses.

On its first try at 150 sentences it was not built on, it read 133 correctly (89%). After fixing what those showed, 147. Run them with `node test/ai.mjs` and the files in `test/sentences/`.

Font: Mona Sans (subset, renamed), SIL Open Font License, in `FONT-LICENSE.txt`.
