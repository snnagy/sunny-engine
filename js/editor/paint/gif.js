// Animated GIF → frames, using the browser's ImageDecoder (Chrome, Edge, recent Safari).
// Elsewhere a GIF simply imports as one picture.

export function canDecodeGif() {
  return typeof window.ImageDecoder === 'function';
}

// Returns [{ blob, width, height, duration (ms) }] or null if not animated / not supported.
export async function decodeGifFrames(file, maxFrames = 60) {
  if (!canDecodeGif() || file.type !== 'image/gif') return null;
  try {
    const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: 'image/gif' });
    await decoder.tracks.ready;
    const count = Math.min(maxFrames, decoder.tracks.selectedTrack?.frameCount ?? 1);
    if (count < 2) return null;
    const frames = [];
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      const c = document.createElement('canvas');
      c.width = image.displayWidth;
      c.height = image.displayHeight;
      c.getContext('2d').drawImage(image, 0, 0);
      const duration = (image.duration ?? 100000) / 1000;
      image.close();
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      frames.push({ blob, width: c.width, height: c.height, duration });
    }
    decoder.close();
    return frames;
  } catch (err) {
    console.warn('gif decode failed', err);
    return null;
  }
}
