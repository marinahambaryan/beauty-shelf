import type { VideoStill } from './video-still';

const STILL_EDGE = 1280;
const LOAD_MS = 20_000;

const heard = (video: HTMLVideoElement, event: string) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('video_unreadable')), LOAD_MS);
    video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
    video.addEventListener('error', () => (clearTimeout(timer), reject(new Error('video_unreadable'))), { once: true });
  });

/** expo-video makes no thumbnails in a browser: the frame is drawn from a video element instead. */
export async function videoStill(uri: string): Promise<VideoStill> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const loaded = heard(video, 'loadeddata');
  video.src = uri;
  await loaded;
  const moved = heard(video, 'seeked');
  video.currentTime = Math.min(0.5, video.duration / 2);
  await moved;
  const scale = Math.min(1, STILL_EDGE / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  const durationMs = video.duration * 1000;
  video.removeAttribute('src');
  video.load();
  if (!blob) throw new Error('video_unreadable');
  return { uri: URL.createObjectURL(blob), width: canvas.width, height: canvas.height, durationMs };
}
