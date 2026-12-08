// Two recorders that start and stop together: one for the screen, and one for
// the camera plus microphone. Kept separate because a canvas composite would
// freeze when the student switches to another tab.
function pickMimeType() {
  const options = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return options.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
}

/** @param {MediaStream} stream */
function record(stream) {
  const chunks = [];
  const mimeType = pickMimeType();
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || 'video/webm' }));
  });
  rec.start(1000);
  return { rec, done };
}

// Pre-start check: asks for the camera and microphone as soon as the page opens.
// Returns the live stream, or throws with a plain-language reason.
export async function requestCameraAndMic() {
  if (!navigator.mediaDevices?.getUserMedia || !navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('This browser cannot record a session. Use Chrome or Edge on a computer.');
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  } catch (err) {
    const reasons = {
      NotAllowedError: 'Camera or microphone access was blocked. Click the camera icon in the address bar, allow both, then refresh the page.',
      NotFoundError: 'No camera or microphone was found. Connect one, then refresh the page.',
      NotReadableError: 'Another app is using the camera or microphone. Close it, then refresh the page.',
    };
    throw new Error(reasons[err.name] || `Could not reach the camera or microphone: ${err.message}`, { cause: err });
  }
  const hasVideo = stream.getVideoTracks().length > 0;
  const hasAudio = stream.getAudioTracks().length > 0;
  if (!hasVideo || !hasAudio) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error(`No ${hasVideo ? 'microphone' : 'camera'} was found. Connect one, then refresh the page.`);
  }
  return stream;
}

export class SessionRecorder {
  // Camera and mic come from the pre-start check, so recording can't begin without them.
  /** @param {MediaStream} camera */
  async start(camera) {
    if (!camera || camera.getTracks().some((t) => t.readyState !== 'live')) {
      throw new Error('Camera and microphone are not connected. Refresh the page and allow them.');
    }
    this.camera = camera;
    this.screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    this.screenRec = record(this.screen);
    this.cameraRec = record(this.camera);
    return { screen: this.screen, camera: this.camera };
  }

  // Calls fn if the student ends screen sharing from the browser's own bar.
  /** @param {() => void} fn */
  onScreenEnded(fn) {
    this.screen?.getVideoTracks()[0]?.addEventListener('ended', fn);
  }

  trackSummary() {
    const kinds = (s) => (s ? s.getTracks().filter((t) => t.readyState === 'live').map((t) => t.kind) : []);
    return { screen: kinds(this.screen), camera: kinds(this.camera) };
  }

  async stop() {
    for (const r of [this.screenRec, this.cameraRec]) {
      if (r && r.rec.state !== 'inactive') r.rec.stop();
    }
    const [screenBlob, cameraBlob] = await Promise.all([this.screenRec.done, this.cameraRec.done]);
    [this.screen, this.camera].forEach((s) => s?.getTracks().forEach((t) => t.stop()));
    return { screenBlob, cameraBlob };
  }
}

// Recordings from MediaRecorder have no duration in their header, so Chrome
// reports Infinity and seeking misbehaves. Jumping far ahead forces the
// browser to work out the real length.
/**
 * @param {HTMLVideoElement} video
 * @returns {Promise<void>}
 */
export function fixDuration(video) {
  return new Promise((resolve) => {
    const ready = () => {
      if (Number.isFinite(video.duration)) return resolve();
      video.addEventListener('durationchange', function once() {
        if (Number.isFinite(video.duration)) {
          video.removeEventListener('durationchange', once);
          video.currentTime = 0;
          resolve();
        }
      });
      video.currentTime = 1e101;
    };
    if (video.readyState >= 1) ready();
    else video.addEventListener('loadedmetadata', ready, { once: true });
  });
}
