import { readFile, rename, writeFile } from 'node:fs/promises';
import { inspect } from 'node:util';
import { Static, Type as T } from '@sinclair/typebox';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { YoutubeConfig } from './config/_youtube';
import { paths, within } from './config/paths';
import { XMLParser } from 'fast-xml-parser';
import { logger } from './util';
const log = logger('youtube');

const TFeedEntry = T.Object({
  title: T.String(),
  published: T.String(),
  'yt:videoId': T.String(),
});
type FeedEntry = Static<typeof TFeedEntry>;
const RSS = T.Object({
  feed: T.Object({
    entry: T.Array(TFeedEntry),
  }),
});

export type YoutubeInit = {
  config: YoutubeConfig;
};

export type VideoNotification = {
  title: string;
  url: string;
  relTime: string;
};
type OnVideoCallback = (video: VideoNotification) => Promise<void>;
export type Youtube = {
  onVideo: (cb: OnVideoCallback) => void;
  shutdown: () => Promise<void>;
};

const compiled = TypeCompiler.Compile(RSS);

const ascending = (a: FeedEntry, b: FeedEntry) => (a.published < b.published ? -1 : a.published > b.published ? 1 : 0);

const toNotif = (video: FeedEntry): VideoNotification => {
  const url = `https://www.youtube.com/watch?v=${video['yt:videoId']}`;
  const d = new Date(video.published).getTime();
  const published = Number.isNaN(d) ? Date.now() : d;
  const relTime = `<t:${Math.floor(published / 1000)}:R>`;
  return { title: video.title, url, relTime };
};

// How long a feed request may take before that poll gives up.
const FETCH_TIMEOUT = 30_000;
// Videos published longer ago than this are never announced, whatever the saved state says: a
// lost or stale record can't send the whole feed again.
const MAX_AGE = 24 * 60 * 60 * 1000;

export const initYoutube = async ({ config }: YoutubeInit): Promise<Youtube> => {
  const { channelId, pollInterval, stateFile: stateFileName } = config;
  const callbacks: OnVideoCallback[] = [];

  // A file in the data directory. Absolute.
  const stateFile = within(paths.data, stateFileName);

  // Set by shutdown: no more polls, and a poll under way announces nothing more.
  let stopped = false;

  // The state file holds the `published` time of the last video announced. undefined: there
  // is no usable record, so which videos were announced is unknown.
  let lastVideo: string | undefined = undefined;
  try {
    const last = (await readFile(stateFile, 'utf-8')).trim();
    if (last !== '' && !Number.isNaN(Date.parse(last))) {
      lastVideo = last;
    } else {
      log.error(`ignoring statefile contents: ${JSON.stringify(last)}`);
    }
  } catch (e) {
    log.error('failed to read statefile', e);
  }

  // Written to a temporary file and renamed into place, so that being stopped mid-write
  // leaves the old record rather than an empty file.
  const saveState = async (published: string) => {
    try {
      const tmp = `${stateFile}.tmp`;
      await writeFile(tmp, published);
      await rename(tmp, stateFile);
    } catch (e) {
      log.error('failed to write statefile', e);
    }
  };

  // Announced: the videos newer than the last one announced (all of them, with no usable
  // record) that were also published within MAX_AGE. Oldest first, each recorded once
  // announced, so the record always ends at the newest announced.
  const pushVideos = async (videos: FeedEntry[]) => {
    const cutoff = Date.now() - MAX_AGE;
    const newVideos = videos
      .filter(v => (lastVideo === undefined || v.published > lastVideo) && Date.parse(v.published) >= cutoff)
      .sort(ascending);

    for (const video of newVideos) {
      if (stopped) return;
      const notif = toNotif(video);
      log.info(`new video: ${notif.title} - ${notif.url}`);
      for (const cb of callbacks) {
        try {
          await cb(notif);
        } catch (e) {
          log.error('callback failed', e);
        }
      }
      lastVideo = video.published;
      await saveState(video.published);
    }
  };

  // `entry` is a list even when the feed has only one.
  const parser = new XMLParser({ isArray: name => name === 'entry' });
  const poll = async () => {
    try {
      const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
      });
      if (!res.ok) {
        log.error(`poll failed: HTTP ${res.status}`);
        return;
      }
      const obj = parser.parse(await res.text());
      if (!compiled.Check(obj)) {
        log.error('rss schema error');
        for (const err of compiled.Errors(obj)) {
          log.error(`${err.path}: ${err.message}`);
        }
        return;
      }
      if (obj.feed.entry.length > 0) {
        await pushVideos(obj.feed.entry);
      }
    } catch (e) {
      log.error('poll failed', e);
    }
  };

  // One poll at a time: each, announcements included, finishes before the wait for the next
  // starts. Polls are pollInterval apart, start to start, unless one overruns.
  let timer: NodeJS.Timeout | undefined = undefined;
  let wake: (() => void) | undefined = undefined;
  const sleep = (ms: number) =>
    new Promise<void>(resolve => {
      wake = resolve;
      timer = setTimeout(resolve, ms);
    });
  const run = async () => {
    // The first poll waits a tick, so that callbacks registered right after initYoutube
    // returns see it.
    let next = Date.now();
    while (!stopped) {
      await sleep(Math.max(0, next - Date.now()));
      if (stopped) break;
      next = Date.now() + pollInterval;
      await poll();
    }
  };
  void run();

  return {
    onVideo: (cb: OnVideoCallback) => {
      callbacks.push(cb);
    },
    shutdown: async () => {
      stopped = true;
      callbacks.length = 0;
      clearTimeout(timer);
      wake?.();
    },
  };
};
