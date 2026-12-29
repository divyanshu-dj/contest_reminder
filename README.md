# 🚀 Contest Reminder

## 📌 Overview

**Contest Reminder** is a **MERN-based** web application that tracks upcoming, ongoing, and completed coding contests from **Codeforces, CodeChef, and LeetCode**. It offers features such as contest filtering, bookmarking, YouTube solution syncing, and Google Calendar integration for reminders, ensuring users never miss a contest.

## Live site

[Open DSA Bunny](https://dsa-bunny.onrender.com) · [Build status](https://github.com/divyanshu-dj/contest_reminder/actions/workflows/build.yml) · [Deployment guide](deploy/README.md)

## ✨ Features

- 📅 Contest Management
   - 📅 **Fetch and display** upcoming, ongoing, and past contests.
   - 🎯 **Apply filters** to view contests from selected platforms.
   - ⭐ **Bookmark contests** for quick and easy access.
- 🎥 YouTube Solution Integration
   - 🔄 **Automatically sync solutions** from **TLE Eliminator** playlists on the 6-hourly cron.
   - 📌 **Manually add a solution link** for the contests the matcher misses (admin only).
- 🗓 Calendar Integration
   - ⏰ **Add a single contest** via a prefilled Google Calendar event.
   - 📋 **Export by platform** as one `.ics` file — imports into Google, Apple and Outlook.
- 🎨 User Interface
   - 📜 **Infinite scrolling** for completed contests.
   - 🌗 **Dark/Light mode toggle.**
   - 📱 **Mobile and tablet responsive design.**
- 🚀 Performance Optimization
   - 🚀 **Redis caching** of the first page, invalidated by a version counter rather than a blocking `KEYS` scan.
   - 🔖 **Cursor pagination** over an indexed `(startTime, _id)`, stable while the cron writes.
   - 🧮 **Status derived on read**, so it is never stale regardless of cache TTL.
   - 📥 **Bulk upserts** — one round trip per refresh instead of one query per contest.
- 🛠️ Deployment and Infrastructure
   - GitHub Actions tests the application with Node.js 24.
   - Render serves the compiled React app and the Express API over HTTPS.
   - A Cloudflare Worker requests a contest refresh every six hours.

- 🔒 Security
   - 🔑 **Bearer-token auth** for manual solution edits.
   - 🧵 **Separate credentials** for the scheduled refresh.
   - 🧹 **Server-side URL allowlist** on stored solution links, so they can't be used for injection.
   - 🚦 **Per-IP rate limiting** backed by Redis, tighter on quota-spending routes.
   - 🔐 **SSL/TLS encryption** for secure HTTPS connections.
- 📊 Analytics
   - 📊 Optional Google Analytics is disabled in production.

## 🛠 Tech Stack

- **Frontend:** React, Vite, TypeScript, TailwindCSS, ShadCN UI
- **Backend:** Node.js, Express, MongoDB, Redis
- **Database:** MongoDB (Mongoose), Redis (ioredis)
- **APIs & Libraries:**
  - `@tanstack/react-query` for data fetching
  - `axios` for API requests
  - `react-router-dom` for navigation
  - `cron` for scheduled contest updates
- Production uses Render Free, a private Render Key Value cache, MongoDB Atlas Free and a scheduled Cloudflare Worker.

## 🔌 API Endpoints

### 📢 Fetch contests

Filtering, search and pagination are all applied by the database, so they cover
every contest rather than only the rows already loaded in the browser.

```http
GET /api/contests?platforms=codeforces,codechef&status=upcoming&q=round&limit=30&cursor=<opaque>
```

| Parameter | Values | Notes |
|---|---|---|
| `platforms` | `codeforces`, `codechef`, `leetcode` (comma separated) | Anything else is ignored |
| `status` | `all`, `upcoming`, `ongoing`, `completed` | Derived from the clock, not stored |
| `q` | free text | Case-insensitive substring of the name, capped at 100 chars |
| `limit` | 1–100 | Defaults to 30, clamped |
| `cursor` | `nextCursor` from a previous response | Opaque `(startTime, _id)` pair |

**Response:**

```json
{
  "contests": [
    {
      "contestId": "cf_2282",
      "platform": "codeforces",
      "name": "Kotlin Heroes: Episode 15",
      "startTime": "2026-12-08T14:35:00.000Z",
      "endTime": "2026-12-08T17:05:00.000Z",
      "duration": 9000,
      "status": "UPCOMING",
      "youtubeVideo": "https://youtu.be/example"
    }
  ],
  "nextCursor": "MjAyNi0xMi0wOFQxNDozNTowMC4wMDBafDY4...",
  "hasMore": true
}
```

Pagination is by cursor rather than offset: the cron inserts contests between a
visitor's page requests, and `skip()` would shift every later row, making the
infinite scroll repeat or skip entries.

### ➕ Add YouTube solution manually

Requires the admin token. Only `https` URLs on YouTube hosts are accepted.

```http
PATCH /api/contests/:contestId/solution
Authorization: Bearer $ADMIN_TOKEN
```

**Request Body:**

```json
{
  "url": "https://youtu.be/example"
}
```

### 🔐 Admin authentication

The manual solution endpoint checks `ADMIN_TOKEN`. The Worker uses a separate `CRON_SECRET` for scheduled refreshes.

This is a deliberate shortcut, not a recommendation. It fits the current shape of the
project — exactly one operator, one privileged operation — and its limits are known:
no identity or audit trail, no expiry, no revocation short of a redeploy, and the
token sits in `sessionStorage`, where any future XSS could read it. `requireAdmin` fails
closed, so an unset `ADMIN_TOKEN` makes the endpoint return `503` rather than opening it.

If a second admin ever needs access, the token should be replaced with identity-based
access rather than reissued: either a Cloudflare Access policy in front of the route
(with the origin locked to Cloudflare and the `Cf-Access-Jwt-Assertion` header verified,
so the origin IP can't be used to bypass it), or Google OIDC with an email allowlist and
a revocable Redis-backed `httpOnly` session cookie.

## ⚙️ Setup & Installation

### 🛠 Prerequisites

- Node.js 24 and npm
- Docker & Docker Compose
- MongoDB instance
- Redis instance

### 🚀 Local setup with Docker

1. **Clone the repository:**
   ```sh
   git clone https://github.com/divyanshu-dj/contest_reminder.git
   cd contest_reminder
   ```
2. **Create a `.env` file in the `backend/` directory:**
   ```env
   MONGO_URI=your_mongo_connection_string
   # Optional. Leave unset to use public playlists.
   # YOUTUBE_API_KEY=
   # Use the Redis connection string from your provider. Keep credentials private.
   REDIS_URL=your_redis_connection_string
   # Generate an admin token for manual solution edits.
   #   openssl rand -hex 32
   # If unset, the admin endpoints reject every request.
   ADMIN_TOKEN=your_admin_token
   ```
3. **Run the application using Docker Compose:**
   ```sh
   docker-compose up -d
   ```
4. **Access the application:**
   - Frontend: `http://localhost:3000`
   - Backend: `http://localhost:5000`

### 🚀 Setup without Docker (Manual Setup)

1. **Clone the repository:**
   ```sh
   git clone https://github.com/divyanshu-dj/contest_reminder.git
   cd contest_reminder
   ```
2. **Install dependencies** (there is no root `package.json`; each app has its own):
   ```sh
   (cd backend && npm install)
   (cd frontend && npm install)
   ```
3. **Set up environment variables:** (Create `.env` file inside `backend/`)
   ```env
   MONGO_URI=your_mongo_connection_string
   # Optional. Leave unset to use public playlists.
   # YOUTUBE_API_KEY=
   REDIS_URL=your_redis_connection_string
   ADMIN_TOKEN=your_admin_token
   ```
4. **Run the backend:**
   ```sh
   cd backend
   npm run dev
   ```
5. **Run the frontend:**
   ```sh
   cd frontend
   npm run dev
   ```
6. **Access the application:**
   - Frontend: `http://localhost:8080` — this is the one to open
   - Backend: `http://localhost:5055` (override with `PORT`; the containers pin `PORT=5000`)

   In production, Express serves both the frontend and `/api/...` on one origin. In
   development Vite's `server.proxy` forwards `/api` to the backend, so there is no CORS
   setup and no API base URL to configure. Point it elsewhere with `VITE_API_TARGET`.

### 🗃 Database migration

Run once after upgrading from a version that stored `startTime`/`endTime` as
strings and `status` as a field. This is a manual migration. Back up existing data before running it.

```sh
cd backend && npm run migrate
```

It converts string dates, removes the stored status, builds the indexes, and
refuses to finish while any string dates remain. Safe to run repeatedly.

### 🧪 Tests

```sh
cd backend && npm test
```

Runs `tsc`, then the Node built-in test runner (`node --test`) over the compiled output —
no test framework dependency. Covers the pagination clamp, the solution-URL allowlist, the
rate limiter (including its fail-open behaviour when Redis is unreachable), and the admin
guard's fail-closed behaviour.

## 🚀 CI/CD Pipeline

[GitHub Actions](.github/workflows/build.yml) runs the [production build](deploy/build.sh) on pull requests into `main` and pushes to `main`. Node.js 24 installs the locked dependencies, runs the backend tests, checks frontend types and builds the UI.

[Render](render.yaml) deploys the new `main` commit once its CI checks pass. The web service runs `node backend/dist/index.js` and checks `/healthz` before going live. The scheduled Worker is released separately. See [deployment and runtime settings](deploy/README.md).

## 🔮 Future Plans

- 🔗 Connect and integrate user coding profiles from multiple platforms.
- 🎴 Create custom cards displaying user statistics and achievements.
- 🗺️ Develop an interactive DSA Weekly Roadmap like a checklist for guided learning which can be printed.
- 📈 Implement Skill Gap Analysis to identify improvement areas.

## 👥 Contributors

- **Divyanshu Kumar Jha** - [GitHub](https://github.com/divyanshu-dj)

## 📜 License

This project is licensed under the MIT License.

