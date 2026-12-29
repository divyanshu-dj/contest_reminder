# DSA Bunny

Render serves the compiled React app and Express API on one origin. The Blueprint selects Free compute in Singapore and a Free private Key Value cache. Keep the workspace on Hobby without a payment method. Render tracks `main` and uses **After CI Checks Pass**. Keep infrastructure sync manual so plan changes can be reviewed separately.

## Connecting Render to GitHub

In the Render web service, select **Git Provider** and choose `divyanshu-dj/contest_reminder` from the repositories available to the Render GitHub App. The public Git URL lets Render clone the repository but does not deliver GitHub events. If the repository is missing, check the app's selected repositories in GitHub.

Set the web service branch to `main` and Auto-Deploy to **After CI Checks Pass**. Verify that the commit in Render Events matches the successful push run in GitHub Actions. Leave Blueprint auto-sync off for separate review of infrastructure changes.

## Releasing a change

1. Open a pull request into `main`. [DSA Bunny CI](../.github/workflows/build.yml) uses a standard GitHub-hosted Linux runner and Node.js 24. It needs only read access to the source. Run `bash deploy/build.sh` locally to reproduce the checks.
2. After merging, look for a successful push run on the new `main` commit. Render waits for that commit’s CI results, runs the same build, then checks `/healthz` before directing traffic to the new release.
3. Compare the live commit in Render with the [Actions run](https://github.com/divyanshu-dj/contest_reminder/actions/workflows/build.yml) and check [service health](https://dsa-bunny.onrender.com/healthz). If checks fail, fix the problem in Git and push again.

The web service and API deploy together. Changes to the [scheduled Worker](worker/) require a separate deployment in Cloudflare.

## Runtime settings

- Build with `bash deploy/build.sh` from the repository root using Node.js 24. Start with `node backend/dist/index.js`. The process uses the host's port.
- Use the internal connection string for `REDIS_URL`. When `MONGO_URI` is absent, the app serves public contest feeds from a rebuildable cache and rejects edits. Redis is never the authoritative store for admin data.
- For persistent edits use an Atlas Free cluster, an application-specific database user restricted to `contestDB`, and the service's outbound IP ranges. Keep connection strings in server-side environment settings. Check older databases for legacy string dates and back them up before migrating. No migration runs automatically.
- The Blueprint generates independent `ADMIN_TOKEN` and `CRON_SECRET` values. Use only the former in the admin page. Database mode matches recent solutions from public YouTube playlist metadata. Optional `YOUTUBE_API_KEY` enables the larger 50-item feed from the API. Keep these values out of the frontend and Git.
- With `REFRESH_MODE=external`, set the actual HTTPS origin in the scheduled Cloudflare Worker's `APP_ORIGIN` and bind `CRON_SECRET` as a secret. The Worker has no public endpoint. It sends a POST every six hours to `/api/internal/refresh`. The API also refreshes stale feeds when visitors return. Empty feeds do not replace previously fetched records.
- Check `/healthz`, `/api/contests?limit=1`, `/bookmarks` and `/admin`. In free hosting mode expect an occasional cold start.
