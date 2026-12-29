import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';

/** Long edge of the picture that stands for a video: it's shown as large as a photo. */
export const STILL_EDGE = 1280;
/** A moment in: the very first frame is often dark or blurred. */
export const stillAt = (seconds: number) => Math.min(0.5, seconds / 2);
const LOAD_MS = 20_000;

export type VideoStill = { uri: string; width: number; height: number; durationMs: number };

/** A picture from a video, its size the way it's watched, and how long it is. Browsers have their own way (video-still.web.ts). */
export async function videoStill(uri: string): Promise<VideoStill> {
  const player = createVideoPlayer(uri);
  try {
    await ready(player);
    const [frame] = await player.generateThumbnailsAsync(stillAt(player.duration), { maxWidth: STILL_EDGE, maxHeight: STILL_EDGE });
    if (!frame) throw new Error('video_unreadable');
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    return { uri: saved.uri, width: saved.width, height: saved.height, durationMs: player.duration * 1000 };
  } finally {
    player.release();
  }
}

const ready = (player: VideoPlayer) =>
  new Promise<void>((resolve, reject) => {
    if (player.status === 'readyToPlay') return resolve();
    const done = (error?: Error) => {
      clearTimeout(timer);
      listening.remove();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => done(new Error('video_unreadable')), LOAD_MS);
    const listening = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') done();
      else if (status === 'error') done(new Error('video_unreadable'));
    });
  });
