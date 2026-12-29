import type { IYoutubeVideo } from './types';

// Extract only the two fields needed from the bounded public Atom feed.
// Never render the feed's markup, load linked resources, or use URLs it supplies.
export function parsePlaylist(xml: string): IYoutubeVideo[] {
    const videos: IYoutubeVideo[] = [];
    if (typeof xml !== 'string' || xml.length > 1024 * 1024) return [];
    for (const entry of xml.split('<entry>').slice(1, 51)) {
        const end = entry.indexOf('</entry>');
        if (end === -1) continue;
        const body = entry.slice(0, end);
        const id = /<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/.exec(body)?.[1];
        const title = /<title>([^<]{1,500})<\/title>/.exec(body)?.[1].trim();
        if (id && title) videos.push({ title, url: 'https://www.youtube.com/watch?v=' + id });
    }
    return videos;
}
