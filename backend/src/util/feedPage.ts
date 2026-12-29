import { ContestQuery } from './contestQuery';
import type { FetchedContest } from './fetchContests';
import { statusFor } from './status';

// Public-only mode is available without Atlas. Cursors refer to a stable contest ID.
export function feedPage(rows: FetchedContest[], query: ContestQuery, cursor: unknown, limit: number, now: Date) {
    const search = query.search.toLowerCase();
    const filtered = rows.filter(c => (
        (!query.platforms.length || query.platforms.some(p => p === c.platform)) &&
        (query.status === 'all' || query.status === statusFor(c.startTime, c.endTime, now).toLowerCase()) &&
        (!search || c.name.toLowerCase().includes(search))
    ));
    const start = typeof cursor === 'string' ? filtered.findIndex(c => c.contestId === cursor) + 1 : 0;
    const contests = filtered.slice(start, start+limit).map(c => ({
        ...c, status: statusFor(c.startTime, c.endTime, now)
    }));
    const hasMore = start + contests.length < filtered.length;
    return { contests, hasMore, nextCursor: hasMore ? contests[contests.length-1].contestId : null };
}
