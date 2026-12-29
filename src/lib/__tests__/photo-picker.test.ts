import * as ImagePicker from 'expo-image-picker';

import { pickPhotos } from '../photo-picker';
import { problemWords } from '../use-pick-photos';
import { videoStill } from '../video-still';

jest.mock('../supabase', () => ({ requireSupabase: jest.fn() }));
jest.mock('../video-still', () => ({ videoStill: jest.fn() }));
jest.mock('expo-video', () => ({}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), VideoExportPreset: { H264_1280x720: 6 } }));
jest.mock('expo-image-manipulator', () => {
  const saved = { uri: 'file:///small.jpg', width: 900, height: 1200 };
  const context = { resize: () => context, renderAsync: async () => ({ ...saved, saveAsync: async () => saved }) };
  return { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate: () => context } };
});

const image = { type: 'image', uri: 'file:///a.jpg', width: 900, height: 1200 };
const video = (more = {}) => ({ type: 'video', uri: 'file:///v.mp4', width: 1920, height: 1080, mimeType: 'video/mp4', duration: 12_000, fileSize: 9_000_000, ...more });
const choose = (...assets: unknown[]) => (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: false, assets });

beforeEach(() => (videoStill as jest.Mock).mockReset().mockResolvedValue({ uri: 'file:///still.jpg', width: 720, height: 1280, durationMs: 12_000 }));

describe('choosing for the Journal', () => {
  it('keeps the order, and gives a video its still picture, turned the way it is watched', async () => {
    choose(video(), image);
    const picked = jest.fn();
    const { photos, problems } = await pickPhotos('library', 10, picked);
    expect(picked).toHaveBeenCalledWith([{ kind: 'video' }, { kind: 'photo' }]);
    expect(photos[0]).toEqual({ uri: 'file:///v.mp4', width: 720, height: 1280, thumbUri: 'file:///still.jpg', video: { durationMs: 12_000, type: 'video/mp4' } });
    expect(photos[1]!.video).toBeUndefined();
    expect(problems).toEqual([]);
  });
  it('leaves out what is too long, too big or unreadable, and keeps the rest', async () => {
    (videoStill as jest.Mock).mockRejectedValueOnce(new Error('video_unreadable'));
    choose(video({ duration: 32_000 }), video({ fileSize: 60 * 1024 * 1024 }), video({ mimeType: 'video/webm', uri: 'file:///v.webm' }), video(), image);
    const { photos, problems } = await pickPhotos('library', 10);
    expect(photos).toHaveLength(1);
    expect(problems).toEqual([{ why: 'long', durationMs: 32_000 }, { why: 'big' }, { why: 'type' }, { why: 'type' }]);
  });
  it('trusts the video itself when the picker does not say how long it is', async () => {
    (videoStill as jest.Mock).mockResolvedValue({ uri: 's', width: 1, height: 1, durationMs: 20_000 });
    choose(video({ duration: null }));
    expect((await pickPhotos('library', 10)).problems).toEqual([{ why: 'long', durationMs: 20_000 }]);
  });
  it('takes no more than fit', async () => {
    choose(...Array.from({ length: 12 }, () => image));
    const { photos, picked } = await pickPhotos('library', 10);
    expect([photos.length, picked]).toEqual([10, 12]);
  });
  it('says what is wrong', () => {
    expect(problemWords([{ why: 'long', durationMs: 32_000 }])).toEqual({ title: 'That video is too long', body: 'It’s 0:32, and a video can be up to 15 seconds. Trim it in your photos first, or choose another one.' });
    expect(problemWords([{ why: 'big' }, { why: 'type' }]).title).toBe('2 videos can’t be added');
  });
});
