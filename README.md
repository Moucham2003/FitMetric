# FitMetric

FitMetric is a full-stack fitness dashboard for adults. Enter measurements once to explore BMI, energy estimates, macronutrient splits and body composition. Save readings to track a weight goal and compare weekly or monthly trends.

[**Open FitMetric**](https://fitmetric-moucham.onrender.com) · [Quick start](#run-locally) · [Analytics](#analytics-and-reports) · [API](#api) · [Deployment guide](docs/DEPLOY.md)

| BMI dashboard | Progress report |
| --- | --- |
| ![BMI dashboard in light mode](docs/dash.webp) | ![Weight chart and weekly report in dark mode](docs/trends.webp) |

Screenshots use fictional data. Open either image for a larger view.

## Architecture

| Layer | Implementation |
| --- | --- |
| Interface | HTML, CSS and JavaScript with responsive layouts, dark mode and SVG charts |
| API | Node.js, Express 5, Joi request validation and central error handling |
| Persistence | MongoDB, Mongoose and optional browser-only guest storage |
| Accounts | Salted scrypt password hashes, revocable cookie sessions and scoped readings |
| Tests | Node test runner, Supertest, jsdom and a temporary MongoDB instance |

## Run locally

Use Node.js 22.9+ (tested on Node 24) and npm. Run these commands in the repository folder.

```sh
npm ci
npm run local
```

Open **http://127.0.0.1:3000**. The first local start downloads MongoDB for your platform. Leave the terminal running and press Ctrl+C to stop. The local development database persists in `~/.fitmetric/db` under your home directory. Run only one instance against this directory.

For an account, choose **Sign in → Create an account**. Enter a display name, email and a password of 12–128 characters. Use a unique password. Open **Profile** to update your name or preferred units, or to sign out. Each account has its own history and weight goal. Signing in and out resets the measurement form. Your previous guest records remain accessible when signed out.

For guest use, select **Reading history → MongoDB on this server** under Measurements. Calculate and save a reading, refresh, and open History. The selector switches between two separate histories. No existing browser data is imported. Live Server, localhost and 127.0.0.1 can have different browser storage even on the same machine.

### Other ways to run

- **Existing MongoDB** — Copy `.env.example` to `.env`, set MONGODB_URI and run `npm start`. Keep credentials out of git. The local development command ignores this URI and uses its own database.
- **Browser only** — Open index.html directly or use VS Code Live Server. Account and server storage controls are hidden in this mode.

## Deployment

The [Render Blueprint](render.yaml) and [Atlas setup guide](docs/DEPLOY.md) cover hosting the Express app. Production requires a MongoDB SRV connection string and an HTTPS reverse proxy. The readiness endpoint is GET /healthz. Keep database credentials in the hosting environment.

## Explore the dashboard

1. Replace the example height and weight. Switching units converts existing entries. Submit to update the current reading.
2. Open **Calories** and add age, sex and daily activity. **Nutrition** reuses these inputs. Adjust protein and fat to see grams and remaining carbohydrates.
3. **Body composition** estimates fat mass and lean mass. It cannot measure muscle directly.
4. In **Goals**, set a target to record the current weight as the starting point. Enter a new weight and select **Update progress**. Restarting replaces the previous starting point.
5. **Save reading** records weight and BMI. After two saves, open **History** to compare weight or BMI over the last 7, 30 or 90 entries. Readings are equally spaced regardless of date.
6. The moon toggles dark mode. Use the printer icon to print or save the current result as a PDF.

## Analytics and reports

Choose **Analytics** to view saved readings for the active account or guest history. Use the 7-, 30- or 90-day filter, or choose All time. Date ranges include today in the browser's local time zone. Switch between weight and BMI, then move the pointer, tap a point or use the slider and arrow keys to inspect a day.

The chart uses the last saved reading per local calendar day. Point spacing reflects elapsed days. Averages give each recorded day equal weight. Change compares the first and last recorded days in the selected range or period. One recorded day shows a dash for change. Weekly groups start on Monday. Monthly groups follow calendar months. The table includes only dates in the selected range, so edge periods can be partial.

If you set a goal, the report compares the latest weight in the range with your current starting and target weights. Switching between a browser and MongoDB guest history changes the readings but keeps the same browser goal. Account goals remain separate.

**Print / PDF** opens the browser print dialog with the selected report. **Export CSV** includes every saved reading in range, even multiple entries on one day. It uses UTC timestamps, kilograms and BMI regardless of display units. Exports contain personal measurements. Keep them private.

## Privacy

Browser history stores weight, BMI and time. MongoDB mode sends height and weight only when you save. The server adds the timestamp and calculates BMI from the stored measurements. Guest goals and the theme remain in browser storage. Account goals are saved in MongoDB. Reset leaves saved records intact.

Local mode binds to loopback for personal development. For guest MongoDB history, each browser origin creates a random 256-bit bearer key in local storage. MongoDB stores its SHA-256 hash with each reading. Anyone with the key can read, change or delete that history. Anyone with direct database access can see the stored measurements. Guest keys cannot be recovered. Delete guest server records from History before clearing site data if you want them removed. Clearing site data alone loses access and leaves server records in place. Keep the local database private.

## API

### Accounts

Passwords are salted and hashed with scrypt. Sign-in creates a seven-day server session with an HttpOnly, SameSite=Strict cookie. Signing out revokes the current session. The server limits failed authentication attempts. Email is a login identifier only. This local build has no email verification or password recovery.

The dashboard sends the header `X-FitMetric: dashboard` on same-origin account requests. Profile writes, logout and account readings also require the current user ID in `X-FitMetric-Account` to detect stale tabs. The session determines who owns the data.

| Route | Purpose |
| --- | --- |
| POST /api/account/register | Create an account and sign in |
| POST /api/account/login | Start a session |
| GET /api/account | Restore the profile or return null |
| PATCH /api/account | Update display name, units or goal |
| POST /api/account/logout | Revoke the current session |
| /api/account/readings | Same reading operations as below, scoped to the signed-in user |

### Guest readings

Guest reading requests require an Authorization header with a Bearer token of 64 lowercase hex characters. Write bodies must be JSON with numeric cm (90–250) and kg (20–350). The server rejects extra fields. All routes use the requesting key's scope.

| Method and route | Response |
| --- | --- |
| GET /api/readings | 200 with newest readings first |
| POST /api/readings | 201 with the saved reading |
| PUT /api/readings/:id | 200 with corrected measurements and original timestamp |
| DELETE /api/readings/:id | 204 on deletion |

Express serves the HTML view and its two assets. Routes and Joi validation live in server/routes and server/middleware, request handlers in server/controllers and the Mongoose schema in server/models. Updating a reading is API-only.

## Methods and limits

- [Adult BMI categories](https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html) apply from age 20. The optional Asian preset retains the original project's thresholds of 18.5, 23, 25 and 30.
- [Mifflin–St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) estimates resting energy for ages 20–78 here. This approximates basal needs. The activity factors 1.4, 1.6, 1.8 and 2.0 are illustrative multipliers. [Physical activity level](https://www.fao.org/4/T1970E/t1970e02.htm) relates total to basal expenditure.
- The example macro split starts at 20% protein, 50% carbohydrate and 30% fat. Sliders use [adult macronutrient ranges](https://odphp.health.gov/sites/default/files/2019-09/2015-2020_Dietary_Guidelines.pdf#page=116). Grams use 4, 4 and 9 kcal/g respectively.
- The [Deurenberg adult equation](https://pubmed.ncbi.nlm.nih.gov/2043597/) approximates body fat. Lean mass is weight minus estimated fat mass.

These estimates are for general information. They cannot diagnose a condition or determine an individual diet. Energy estimates exclude pregnancy and breastfeeding.

## Regression checks

Run `npm test` after `npm ci`. The integration suite starts a temporary MongoDB instance, independent of your saved history. The first test run may need an internet connection to download MongoDB. Supertest checks request validation, CRUD, account isolation, session expiry and logout. jsdom exercises the calculator against the running API.


Run `node tests/dashboard.cjs` in the project root. The dependency-free tests simulate form controls and local storage. They cover unit conversion, BMI boundaries, profile requirements, both energy equations, macro adjustments, body composition, gain and loss goals, history and theme selection. Browser rendering and print layout need separate visual testing.
