# DouVoyage

**Two Travellers. Different Dreams. One Perfect Journey.**

DouVoyage is a collaborative travel-planning website. Two people can complete separate travel profiles, see how their priorities overlap, choose a destination together, and build a trip around their individual limits and shared interests.

## Run locally

Install Node.js 22.12 or later and run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [the website](http://127.0.0.1:5173) or go straight to [the complete demo](http://127.0.0.1:5173/demo). The Express API runs on port 3001. Vite proxies HTTP and Socket.IO requests to it. The default setup creates a persistent local data file and needs no external API keys.

Copy `.env.example` to `.env` when you want to configure services or change defaults. Use `Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` in a POSIX shell.

### Try the website

1. Open **Try the full demo**, then **Launch Demo**. Review the ₹20,000 mountain-loving profile and the ₹25,000 coast-loving profile.
2. Continue to the compatibility report, open recommendations, and adjust the fairness slider. Inspect each traveller’s score and compare up to three destinations.
3. Vote as Traveller A and Traveller B, select a mutually approved destination, and generate the itinerary.
4. Vote on activities, replace or reorder them, and check the budget. Open the summary to print, export a PDF, save the trip, or create a public itinerary link.

For a real collaboration test, create a room and join from a second browser profile or an incognito window. To test on two physical devices, both browsers need access to the same hosted origin. **Plan on one device** uses the same planner with two editable profiles and no prefilled preferences.

## Configuration

| Key | Purpose |
| --- | --- |
| `PORT` | Express port. Defaults to 3001. |
| `APP_URL`, `APP_ORIGINS` | Canonical browser origin and optional comma-separated extra origins. |
| `SECURE_COOKIES`, `TRUST_PROXY` | HTTPS cookie settings and exact trusted reverse-proxy hop count. |
| `DOUVOYAGE_DATA_FILE` | Single-instance JSON store. Defaults to `data/douvoyage.json`. |
| `MONGODB_URI`, `MONGODB_DATABASE` | Enable Mongoose storage and set the MongoDB database name. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional Gemini provider for extracting preferences and refining validated catalogue-based schedules. |
| `SMTP_URL`, `MAIL_FROM` | Password reset delivery. During local development without SMTP, reset links are displayed only to loopback requests. |
| `CONTACT_EMAIL`, `VITE_CONTACT_EMAIL` | Optional support mailbox for SMTP forwarding and public display. Valid contact submissions are saved in the selected store. |
| `VITE_API_TARGET` | Optional development proxy target. Defaults to the local Express host and `PORT`. |
| `VITE_MAP_TILES_URL`, `VITE_MAP_ATTRIBUTION` | Optional production map tile provider and its required attribution. |
| `VITE_ROUTING_API_URL` | Optional OSRM-compatible HTTPS origin for on-demand driving directions. Unrouted lines are explicitly marked illustrative. |

User sessions use opaque, HttpOnly cookies. Passwords are hashed and reset tokens are single-use. Room API requests and Socket.IO subscriptions require membership. Public links show scheduled activities and destination information with personal preferences, budgets, votes and account data omitted.

## Seed and validate

```sh
npm run seed
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The seed catalogue contains 57 destinations. The seed command upserts records in MongoDB when configured and initializes the local store otherwise. The website and tests can run with local persistence and deterministic itinerary generation.

The Node test suite covers the fairness calculation, sorting, hard constraints, per-person budgets, itinerary validation, session recovery and independent votes across two Socket.IO clients. Browser tests exercise the website’s interactive planning flows.

## Deploy

1. Use a Node.js host that supports long-lived WebSocket connections. Install dependencies with `npm ci` and build the site with `npm run build`.
2. Set `NODE_ENV=production`, `APP_URL` to the HTTPS site origin, and `SECURE_COOKIES=true`. Set `TRUST_PROXY` to match the hosting topology and forward WebSocket traffic at `/socket.io`.
3. Configure MongoDB or mount a durable volume for `DOUVOYAGE_DATA_FILE`. Run `npm run seed` with the deployment’s database settings.
4. Start Express with `npm start`. The same origin serves the website, API, deep links and Socket.IO.
5. Configure SMTP for production password resets. For production map traffic, configure a tile service suitable for the expected usage. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

The local JSON store is intended for a single server process. For deployments needing multiple live instances, use MongoDB plus a shared Socket.IO adapter and configure the load balancer for Engine.IO sessions. The supplied server runs as one live instance.

The DouVoyage Vercel project uses `vercel.json` to forward API and Socket.IO requests to `duovoyage-api.onrender.com` and serve React Router pages on direct visits. That Render service defaults to `https://duovoyage.vercel.app` as its public origin. Set `APP_URL` explicitly when using a different domain. Create MongoDB Atlas on the MongoDB website, add the Render service's outbound IP ranges to the Atlas access list, and set `MONGODB_URI` in the Render service's environment. [Render's MongoDB Atlas setup](https://render.com/docs/connect-to-mongodb-atlas)

## Project structure

| Path | Contents |
| --- | --- |
| `src/pages`, `src/components`, `src/context` | React routes, landing, authentication, waiting room, questionnaire and dashboard. |
| `src/trip` | Compatibility, rankings, destination details, itinerary, maps, budget and summaries. |
| `shared` | Destination catalogue, preferences, deterministic recommendation and itinerary engines. |
| `server` | Express controllers, session authentication, persistence, Socket.IO and optional AI integration. |
| `tests`, `e2e` | Domain, API, live-collaboration and browser tests. |

## Data and media

- Travel cost, season and accessibility values are curated planning estimates. Use providers’ current information to confirm costs, routes and accessibility before booking.
- Compatibility scores are calculated from submitted preferences. Rankings use the average of both individual scores minus the fairness coefficient multiplied by their absolute difference.
- Featured photography is credited in [Image credits](public/images/CREDITS.md). Some other catalogue entries use representative scenery. Map markers are approximate when their activity records lack exact points.
- Basemap data © OpenStreetMap contributors. [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright) · [OSRM route API](https://project-osrm.org/docs/v5.24.0/api/)
- Manrope and Playfair Display are bundled under their SIL Open Font Licenses in `public/fonts`.
