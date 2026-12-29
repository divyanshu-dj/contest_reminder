import cron from 'node-cron';
import { Contest } from '../model/Contest';
import { redis, invalidateContestCache } from '../config/redis';
import { loadContests, FetchedContest } from './fetchContests';
import { youtubeSolution } from './youtubeSolution';
import { PLATFORMS } from './contestQuery';

const lastUpdate = 'bunny:last-success';
const snapshotKey = 'bunny:public-feeds';
const SIX_HOURS = 6 * 60 * 60 * 1000;
export const hasDatabase = Boolean(process.env.MONGO_URI);
let snapshot: FetchedContest[] = [];
let updatedAt = 0;
let attemptedAt = 0;
type Summary = { ok: true; fetched: number; platforms: string[] };
let inFlight: Promise<Summary> | undefined;

// The free service runs a single Node process. Concurrent requests share a refresh.
// Cache-only mode serves public feeds during initial provisioning and never accepts edits.
export const publicRows = () => snapshot;
export const refreshTime = () => updatedAt ? new Date(updatedAt).toISOString() : null;

async function update(): Promise<Summary> {
    attemptedAt = Date.now();
    const rows = await loadContests();
    const platforms = PLATFORMS.filter(p => rows.some(c => c.platform === p));
    if (hasDatabase) {
        // Never overwrite a solution URL when updating contest metadata.
        for (let i=0; i<rows.length; i+=250) {
            await Contest.bulkWrite(rows.slice(i, i+250).map(contest => ({
                updateOne: {
                    filter: { contestId: contest.contestId },
                    update: { $set: contest }, upsert: true
                }
            })), { ordered: false });
        }
        if (process.env.YOUTUBE_API_KEY) await youtubeSolution();
    } else {
        const merged = new Map(snapshot.map(c => [c.contestId, c]));
        for (const c of rows) merged.set(c.contestId, c);
        snapshot = [...merged.values()].sort((a,b) =>
            b.startTime.getTime()-a.startTime.getTime() || b.contestId.localeCompare(a.contestId)
        );
        await redis.set(snapshotKey, JSON.stringify(snapshot)).catch(() => undefined);
    }
    await invalidateContestCache();
    updatedAt = Date.now();
    await redis.set(lastUpdate, updatedAt, 'EX', 24*3600).catch(() => undefined);
    console.log('Refresh complete', rows.length, platforms.join(','));
    return { ok: true, fetched: rows.length, platforms };
}

export function refresh(): Promise<Summary> {
    // A cold boot can coincide with the external timer. Don't repeat its import.
    if (updatedAt && Date.now() - updatedAt < 60000) {
        return Promise.resolve({ok: true, fetched: 0, platforms: []});
    }
    if (!inFlight) inFlight = update().finally(() => { inFlight = undefined; });
    return inFlight;
}

export async function ensureFresh() {
    if (process.env.REFRESH_MODE === 'off') return;
    if (inFlight && updatedAt === 0) return inFlight;
    if (Date.now() - attemptedAt < 5 * 60 * 1000 || Date.now() - updatedAt < SIX_HOURS) return;
    if (!updatedAt) return refresh();
    void refresh().catch(() => console.warn('Refresh failed. Retaining previous results.'));
}

export async function initRefresh() {
    if (process.env.REFRESH_MODE === 'off') return;
    const last = Number(await redis.get(lastUpdate).catch(() => null)) || 0;
    if (!hasDatabase) {
        const cached = await redis.get(snapshotKey).catch(() => null);
        if (cached) snapshot = JSON.parse(cached, (key, value) =>
            key === 'startTime' || key === 'endTime' ? new Date(value) : value
        );
        if (snapshot.length) updatedAt = last;
    } else if (await Contest.exists({})) {
        updatedAt = last || 1;
    }
    if (process.env.REFRESH_MODE !== 'external') {
        cron.schedule('0 */6 * * *', () => {
            void refresh().catch(() => console.warn('Scheduled refresh failed'));
        });
    }
    await ensureFresh().catch(() => console.warn('Initial refresh failed. Will retry.'));
}
