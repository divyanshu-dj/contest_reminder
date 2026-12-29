import { describeError } from './http';

import { Contest, IContest } from '../model/Contest';
import axios from 'axios';

import { IYouTubeApiResponse, IYoutubeVideo } from './types';
import { parsePlaylist } from './playlist';
import { findBestMatch } from './matchSolution';

const YT_PLAYLIST = {
    codeforces: 'PLcXpkI9A-RZLUfBSNp-YQBCOezZKbDSgB',
    codechef: 'PLcXpkI9A-RZIZ6lsE0KCcLWeKNoG45fYr',
    leetcode: 'PLcXpkI9A-RZI6FhydNz3JBt_-p_i25Cbr'
}

const fetchVideos = async (playlistId: string): Promise<IYoutubeVideo[]> => {
    try {
        if (!process.env.YOUTUBE_API_KEY) {
            const {data} = await axios.get<string>('https://www.youtube.com/feeds/videos.xml', {
                params: {playlist_id: playlistId}, timeout: 8000, maxContentLength: 1024*1024,
                responseType: 'text', maxRedirects: 0
            });
            const videos = parsePlaylist(data);
            console.log('Public playlist titles fetched:', videos.length);
            return videos;
        }
        const { data } = await axios.get<IYouTubeApiResponse>(
            'https://www.googleapis.com/youtube/v3/playlistItems',
            {
                timeout: 12000,
                params: {
                    part: 'snippet',
                    fields: 'items(snippet(title,resourceId/videoId))',
                    maxResults: 50,
                    key: process.env.YOUTUBE_API_KEY,
                    playlistId
                }
            }
        );
        console.log('Videos fetched:', data.items.length);
        return data.items.map((item: { snippet: { title: string; resourceId: { videoId: string } } }) => ({
            title: item.snippet.title,
            url: `https://www.youtube.com/watch?v=${item.snippet.resourceId.videoId}`
        }));
    } catch (error) {
        console.error('Playlist fetch failed');
        return [];
    }
}

export const youtubeSolution = async (): Promise<IContest[]> => {
    try {
        const [codeforces, codechef, leetcode] = await Promise.all([
            fetchVideos(YT_PLAYLIST.codeforces),
            fetchVideos(YT_PLAYLIST.codechef),
            fetchVideos(YT_PLAYLIST.leetcode)
        ]);

        if (!codeforces.length && !codechef.length && !leetcode.length) return [];
        const platformVideos = {
            codeforces,
            codechef,
            leetcode
        };

        const contests = await Contest.find({
            endTime: { $lt: new Date() },
            youtubeVideo: { $exists: false }
        });
        console.log('Contests fetched:', contests.length);

        const bulkOps = contests
            .map(contest => {
                const videos = platformVideos[contest.platform as keyof typeof platformVideos];
                const match = findBestMatch(contest.name, videos);
                
                return match ? {
                    updateOne: {
                        filter: { _id: contest._id, youtubeVideo: { $exists: false } },
                        update: { $set: { youtubeVideo: match.url } }
                    }
                } : null;
            })
            .filter(op => op !== null);

        // Execute bulk update
        if (bulkOps.length > 0) {
            await Contest.bulkWrite(bulkOps as any);
            console.log(`Updated ${bulkOps.length} contests with YouTube links`);
        }

        return contests;
    } catch (error) {
        console.error('Error matching YouTube solutions:', describeError(error));
        return [];
    }
};

