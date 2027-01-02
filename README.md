# The Little Red Hen

A site for Seattle's Green Lake honky-tonk: what is on tonight, the next three weeks, the weekly regulars, and how to get there. Live at [little-red-hen.vercel.app](https://little-red-hen.vercel.app).

It works with no database. The weekly schedule fills every night by itself, so the listings never go stale. Connect Firebase and staff can add booked bands, which replace the regular listing for that night.

- **Open now** and **tonight** follow Seattle time, including the hours after midnight.
- **Search and filters** by tonight, week or month.
- **Learn to dance** at `/dance.html`: footprints that move to the beat for the two-step, Electric Slide, waltz and swing, leading or following, at any speed, with a timing test.
- **Add to calendar** for any night, or subscribe to all seven weekly nights.
- **Admin page** at `/admin.html` for shows and weekly events, once turned on.

## Run it

```bash
npm install
npm start          # http://localhost:8000
npm test           # dates, listings, calendar files
npm run test:e2e   # the pages in a browser, admin included
```

There is no build step. Install the test browser once with `npx playwright install chromium`.

## Change the facts

Hours, address and the weekly schedule are in [`js/venue.js`](js/venue.js). They were checked against [the bar's own site](https://www.littleredhenseattle.com/) on December 28, 2026. The same weekly list is in `index.html` for visitors without JavaScript, and a test fails if the two differ. Run `npm run calendar` afterwards to rewrite `weekly.ics`. Happy hour and the hours in "Plan Your Visit" are in `index.html`.

## Turn on the admin page

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and add a web app.
2. Paste its settings into `js/firebase-config.js`.
3. Create a Firestore database and publish [`firestore.rules`](firestore.rules).
4. Turn on Email/Password sign-in under Authentication and add a user.
5. In Firestore, create a collection called `admins` with a document whose ID is that user's UID. Only listed users can edit.

## Files

| Path | What it does |
|---|---|
| `js/venue.js` | Facts about the bar |
| `js/nights.js` | Dates, listings, calendar files |
| `js/shows.js` | Public listings |
| `js/dances.js` | The dances: where each foot goes, and timing scores |
| `js/dance.js` | Practice page |
| `weekly.ics` | Calendar people subscribe to, written by `npm run calendar` |
| `js/admin.js` | Admin page |
| `js/store.js` | The only code that talks to Firebase |

Pushes to `master` deploy to Vercel and GitHub Pages.
