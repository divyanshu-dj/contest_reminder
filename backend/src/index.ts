import express from 'express';
import path from 'node:path';
import { hasDatabase, initRefresh, ensureFresh, publicRows, refresh, refreshTime } from './util/cron';
import { feedPage } from './util/feedPage';
import { Contest } from './model/Contest';
import connectDB from './config/db';
import { redis, invalidateContestCache, contestCacheVersion, cacheGet, cacheSet } from './config/redis';
import { isAllowedYoutubeUrl } from './util/validate';
import { rateLimit, requireAdmin, matchesSecret } from './util/guards';
import { statusFor } from './util/status';
import {
    buildContestFilter,
    cacheKeyFor,
    clampLimit,
    decodeCursor,
    encodeCursor,
    parsePlatforms,
    parseSearch,
    parseStatus,
} from './util/contestQuery';
import dotenv from "dotenv";

dotenv.config();

const PAGE_SIZE = 30;
const CACHE_EXPIRY = 6 * 60 * 60; // 6 hours

const app = express();

// The frontend and API share the same origin. Render provides the TLS proxy.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));
app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
    next();
});

let initialized = false;
app.get('/healthz', (_req, res) => {
    res.status(initialized ? 200 : 503).json({
        ready: initialized, lastRefresh: refreshTime(),
        storage: hasDatabase ? 'database' : 'public-feeds',
        edits: Boolean(hasDatabase && process.env.ADMIN_TOKEN),
        videos: hasDatabase,
        videoSource: hasDatabase ? (process.env.YOUTUBE_API_KEY ? 'api' : 'public-playlists') : null
    });
});

app.post('/api/internal/refresh', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || !matchesSecret(req.get('authorization') ?? '', 'Bearer ' + secret)) {
        return void res.sendStatus(401);
    }
    if (!initialized) return void res.sendStatus(503);
    try {
        res.json(await refresh());
    } catch {
        res.status(503).json({ ok: false });
    }
});

app.get('/api/contests', rateLimit(redis, { prefix: 'read', windowSec: 60, max: 120 }), async (req, res) => {
    try {
        res.set('Cache-Control', 'no-store');
        if (!initialized) return void res.status(503).json({ error: 'Starting up' });
        await ensureFresh().catch(() => undefined);
        const limit = clampLimit(req.query?.limit, PAGE_SIZE);
        const query = {
            platforms: parsePlatforms(req.query?.platforms),
            status: parseStatus(req.query?.status),
            search: parseSearch(req.query?.q),
            cursor: decodeCursor(req.query?.cursor),
        };

        if (!hasDatabase) {
            const rows = publicRows();
            if (!rows.length) return void res.status(503).json({ error: 'Contest feeds unavailable' });
            return void res.json(feedPage(rows, query, req.query.cursor, limit, new Date()));
        }

        const cacheKey = cacheKeyFor(query, limit, await contestCacheVersion());
        const cached = cacheKey ? await cacheGet(cacheKey) : null;

        let page: { contests: any[]; nextCursor: string | null; hasMore: boolean };

        if (cached) {
            page = JSON.parse(cached);
        } else {
            // One extra row tells us whether another page exists, which replaces
            // a countDocuments() on every cache miss.
            const docs = await Contest.find(buildContestFilter(query, new Date()))
                .sort({ startTime: -1, _id: -1 })
                .limit(limit + 1)
                .lean();

            const hasMore = docs.length > limit;
            const rows = hasMore ? docs.slice(0, limit) : docs;

            page = {
                contests: rows,
                nextCursor: hasMore && rows.length > 0 ? encodeCursor(rows[rows.length - 1]) : null,
                hasMore,
            };

            if (cacheKey) await cacheSet(cacheKey, JSON.stringify(page), CACHE_EXPIRY);
        }

        // Status is attached after the cache, never inside it. Caching a derived
        // status would just reintroduce the staleness the derivation removes -
        // a contest would still claim to be UPCOMING for the length of the TTL.
        const now = new Date();
        res.json({
            contests: page.contests.map(contest => ({
                ...contest,
                status: statusFor(new Date(contest.startTime), new Date(contest.endTime), now),
            })),
            nextCursor: page.nextCursor,
            hasMore: page.hasMore,
        });
    } catch (error) {
        console.error("❌ Error fetching contests:", error);
        res.status(500).json({ error: "Failed to fetch contests" });
    }
});

// Manually attach a solution video, for the cases the cron's matcher misses.
// This is the only write endpoint; YouTube solution syncing runs on the cron.
app.patch(
    '/api/contests/:contestId/solution',
    rateLimit(redis, { prefix: 'solution', windowSec: 60, max: 30 }),
    requireAdmin,
    async (req, res) => {
        if (!hasDatabase || !initialized) return void res.status(503).json({ error: 'Database unavailable' });
        const { contestId } = req.params;
        const { url } = req.body ?? {};

        // This value is rendered into an <a href> by the frontend, so the
        // allowlist is enforced here rather than trusting the client's regex.
        if (!isAllowedYoutubeUrl(url)) {
            res.status(400).json({ error: "url must be an https YouTube link" });
            return;
        }

        try {
            const contest = await Contest.findOneAndUpdate(
                { contestId },
                { youtubeVideo: url },
                { new: true }
            );

            if (!contest) {
                res.status(404).json({ error: "Contest not found" });
                return;
            }

            await invalidateContestCache();

            res.status(200).json(contest);
        } catch (error) {
            console.error("❌ Error adding solution URL:", error);
            res.status(500).json({ error: "Failed to add solution URL" });
        }
    }
);

// Never let an unknown API endpoint fall through to the React router.
app.use('/api', (_req, res) => void res.status(404).json({ error: 'Unknown API endpoint' }));
const site = path.resolve(__dirname, '../../frontend/dist');
app.use(express.static(site, { index: false }));
app.get(['/', '/bookmarks', '/admin'], (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(site, 'index.html'));
});

const port = Number(process.env.PORT) || 5055;
async function start() {
    if (hasDatabase) {
        await connectDB();
        // Only create missing application indexes. Never drop existing indexes.
        await Contest.createIndexes();
    }
    app.listen(port, () => console.log('DSA Bunny listening on port', port));
    await initRefresh();
    initialized = true;
}
start().catch(() => {
    console.error('DSA Bunny failed to initialize. Check the database and cache settings.');
    process.exit(1);
});
