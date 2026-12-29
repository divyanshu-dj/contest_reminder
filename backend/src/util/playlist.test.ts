import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaylist } from './playlist';

test('public playlist derives the canonical link only from the video id', () => {
    const xml = '<feed><title>Playlist title</title><entry><yt:videoId>a-bcd_12345</yt:videoId><title>Weekly Contest 555</title><link href="https://example.com"/></entry></feed>';
    assert.deepEqual(parsePlaylist(xml), [{title:'Weekly Contest 555',url:'https://www.youtube.com/watch?v=a-bcd_12345'}]);
});
test('ignore malformed, oversized and incomplete playlist entries', () => {
    assert.deepEqual(parsePlaylist('<entry><yt:videoId>a/path-1234</yt:videoId><title>Fake</title></entry>'), []);
    assert.deepEqual(parsePlaylist('<entry><yt:videoId>a-bcd_12345</yt:videoId></entry><entry><title>Only title</title></entry>'), []);
    assert.deepEqual(parsePlaylist('<entry><yt:videoId>a-bcd_12345</yt:videoId><title>Partial</title>'), []);
    assert.deepEqual(parsePlaylist(' '.repeat(1024*1024+1)), []);
});
