# Workout

A phone app for logging every kind of workout: gym, home, or home with some equipment. It works offline, needs no account, and keeps your data on your phone.

## Put it on your phone

1. On GitHub, open this repository's **Settings**, then **Pages**. (On a free GitHub account the repository must be public. Your workout data is never in it.)
2. Under **Build and deployment**, choose **Deploy from a branch**, pick the branch and the `/ (root)` folder, then **Save**.
3. Wait a minute or two, then open the address GitHub shows on your phone.
4. **iPhone (Safari):** tap Share, then **Add to Home Screen**. **Android (Chrome):** tap the menu, then **Add to Home screen**.
5. Open the app from its new icon *before* you start logging. On iPhone, the icon and the Safari page keep separate data.

## Look after your data

Everything is stored only on that phone. In **Settings**, tap **Back up everything** about once a month and keep the file somewhere safe. **Restore a backup** brings it back, or moves it to a new phone.

## Share workouts

- **Friends:** Settings, Share my workouts, tick some, Make file, then send it.
- **Trainers:** Settings, Client programs, Create new program, then Send. Your own workouts and plan are not affected, and the client's name is not in the file. The file holds only the program and your name, no history or body data. Clients see it in Workouts, under your name. If you change a program, send it again: it replaces the old version.
- **To use a file you received:** save it to your phone, then Settings, Import a file.

## For developers

No build step and no dependencies.

    npm start      # http://localhost:8080
    npm test       # calculations, storage, plans, files
    npm run e2e    # browser run-through (needs Playwright)

- `lib/` is logic without a page, `screens/` has one file per area, `ui.js` has shared page pieces.
- **To release:** add an entry at the top of `lib/changes.js`, copy it to `CHANGELOG.md`, and set the same `VERSION` in `sw.js`. Phones only update when that version changes. `npm test` checks that all three agree.
- While developing, turn on "Bypass for network" for service workers in the browser's tools, or you will see the cached version.
- A new file must also be added to the list in `sw.js`, or it will not work offline.
- `node scripts/import-exercises.mjs <exercises.json>` rebuilds the exercise list from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain).
- Design and plan: `docs/superpowers/`.
- Fonts: Barlow, SIL Open Font License (`fonts/OFL.txt`).
