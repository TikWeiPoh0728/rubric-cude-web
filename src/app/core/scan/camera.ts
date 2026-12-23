/** The browser's camera, as far as scanning needs it. */

/** The rear camera if there is one. Null when there is no camera or the user says no. */
export async function openCamera(): Promise<MediaStream | null> {
  // Missing on pages that are not https (or localhost).
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  } catch {
    return null;
  }
}

export function closeCamera(stream: MediaStream | null): void {
  stream?.getTracks().forEach(track => track.stop());
}

/**
 * The middle square of the current video frame, which is what the viewfinder shows.
 * Null until the video has a picture.
 */
export function grabSquare(video: HTMLVideoElement, size = 320): ImageData | null {
  const side = Math.min(video.videoWidth, video.videoHeight);
  if (!side) return null;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size);
}
