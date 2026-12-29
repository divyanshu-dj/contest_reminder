# DSA Bunny

Render serves the compiled React app and Express API on one origin. The Blueprint selects Free compute in Singapore and a Free private Key Value cache. Keep the workspace on Hobby without a payment method. Automatic application deploys are off. Review any future plan or Blueprint changes before applying them.

- Build with `bash deploy/build.sh` from the repository root using Node.js 24. Start with `node backend/dist/index.js`. The process uses the host's port.
- Use the internal connection string for `REDIS_URL`. When `MONGO_URI` is absent, the app serves public contest feeds from a rebuildable cache and rejects edits. Redis is never the authoritative store for admin data.
- For persistent edits use an Atlas Free cluster, an application-specific database user restricted to `contestDB`, and the service's outbound IP ranges. Keep connection strings in server-side environment settings. Check older databases for legacy string dates and back them up before migrating. No migration runs automatically.
- The Blueprint generates independent `ADMIN_TOKEN` and `CRON_SECRET` values. Use only the former in the admin page. Database mode matches recent solutions from public YouTube playlist metadata. Optional `YOUTUBE_API_KEY` enables the larger 50-item feed from the API. Keep these values out of the frontend and Git.
- With `REFRESH_MODE=external`, set the actual HTTPS origin in the scheduled Cloudflare Worker's `APP_ORIGIN` and bind `CRON_SECRET` as a secret. The Worker has no public endpoint. It sends a POST every six hours to `/api/internal/refresh`. The API also refreshes stale feeds when visitors return. Empty feeds do not replace previously fetched records.
- Check `/healthz`, `/api/contests?limit=1`, `/bookmarks` and `/admin`. In free hosting mode expect an occasional cold start.
