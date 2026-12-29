import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedPage } from './feedPage';
import { ContestQuery } from './contestQuery';
const now = new Date(10000);
const rows = [30000, 10000, 2000].map(n => ({
  platform: n === 10000 ? 'codechef' : 'codeforces',
  name: 'Round ' + n, contestId: String(n), startTime: new Date(n),
  endTime: new Date(n+1000), duration: 1, url: 'https://example.org/'
}));
const base: ContestQuery = { platforms: [], search: '', status: 'all', cursor: null };
test('public mode returns complete pages and computes status at read time', () => {
  const page = feedPage(rows, base, null, 2, now);
  assert.deepEqual(page.contests.map(c => c.status), ['UPCOMING', 'ONGOING']);
  assert.equal(page.hasMore, true);
  const last = feedPage(rows, base, page.nextCursor, 2, now);
  assert.equal(last.nextCursor, null);
  assert.equal(last.contests[0].status, 'COMPLETED');
});
test('public mode filters the whole feed before paginating', () => {
  const q: ContestQuery = {...base, search: 'ROUND 2', platforms: ['codeforces'], status:'completed'};
  assert.equal(feedPage(rows, q, null, 1, now).contests[0].contestId, '2000');
  assert.equal(feedPage(rows, {...q, platforms:['codechef']}, null, 1, now).contests.length, 0);
});
