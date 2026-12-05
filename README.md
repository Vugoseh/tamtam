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

- A plain HTML/CSS/JS web app with no build step and no server. It installs on an iPhone from Safari (Share › Add to Home Screen).
- It works offline (`sw.js`). Bump `VERSION` in `sw.js` on every release so phones pick up the new files.
- All data stays on the phone: `localStorage` for everything, plus IndexedDB for art photos. There's no account, no tracking and no ads.
- Settings › Backup saves a JSON file (photos included) that she can keep in Files or iCloud Drive, and restore later.

## Run it locally

```
python -m http.server 8000
```

Then open http://localhost:8000.
