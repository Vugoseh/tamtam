# TAMTAM

A calm routine companion for one person's real life: time with God, teaching and ministry, goals, money and art.

It was redesigned from scratch in December 2026 from her own questionnaire answers. Her one wish was: *"Help me with routine."*

## What it does

- **Today:** her verse, a "Morning with God" checklist, just a few tasks, upcoming birthdays and lessons, and an evening reflection.
- **Word:** Bible reading plans with progress, plus a journal. Notes marked "for teaching" show up in Ministry.
- **Prayer:** people, requests, answered prayers and birthdays.
- **Ministry:** lesson and meeting plans with a timed outline, and groups she can message on WhatsApp.
- **Me:** "My week" (the meaningful things she did), goals broken into small steps, money in US dollars (savings goals, tithes and offerings, spending), and an art gallery she can share from.

## How it works

- A plain HTML/CSS/JS web app with no server. It installs on a phone from the browser (iPhone: Safari › Share › Add to Home Screen).
- It needs nothing outside GitHub Pages to open: the fonts are stored in `fonts/` (Fraunces and Nunito, SIL Open Font License), not loaded from Google Fonts.
- `app.js` is **built** from `src/app.js` and `src/polyfills.js` into plain ES5, so it also runs on older Android and iPhone browsers. Edit the files in `src/`, then run `npm install` (once) and `npm run build`.
- If anything stops it from starting, the page shows a message with the browser's details instead of a blank screen.
- It works offline (`sw.js`). It loads fresh files from the internet first and uses the saved copy only when offline or very slow, so a phone can't get stuck on an old version. On every release, bump `VERSION` in `sw.js` and the `?v=` number on `app.js` and `styles.css` in `index.html` (and in `sw.js`).
- All data stays on the phone: `localStorage` for everything, plus IndexedDB for art photos. There's no account, no tracking and no ads.
- Settings › Backup saves a JSON file (photos included) that she can keep in Files or iCloud Drive, and restore later.

## Run it locally

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Second copy on Firebase

Some networks can't reach github.io, so TAMTAM also lives on Firebase Hosting as its own site (`tamtam-routine`) inside the La Saveur Firebase project. It doesn't touch the La Saveur site. From this folder:

```
firebase login
firebase hosting:sites:create tamtam-routine
firebase deploy --only hosting
```

The first two commands are needed only once. Run `firebase deploy --only hosting` again after each release.
