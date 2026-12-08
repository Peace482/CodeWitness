import { SessionRecorder, fixDuration, requestCameraAndMic } from './recorder.js';

/** Page elements by id. Typed loosely as any of the element kinds this page uses. */
const $ = (/** @type {string} */ id) =>
  /** @type {HTMLElement & HTMLVideoElement & HTMLButtonElement} */ (document.getElementById(id));
let recorder = null;
let startedAt = null;
let cameraStream = null;

/** @param {string} text @param {string} state */
function setStatus(text, state) {
  $('status').textContent = text;
  $('status').dataset.state = state;
}

/** Which of the three steps the page shows: setup, recording or review. @param {string} stage */
function setStage(stage) {
  document.body.dataset.stage = stage;
}

// ---------- Recording indicator and timer ----------
let timerId = 0;
/** @param {number} ms */
const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function startTimer() {
  $('rec-label').textContent = 'Recording';
  const tick = () => { $('timer').textContent = clock(performance.now() - startedAt); };
  tick();
  timerId = window.setInterval(tick, 500);
}
/** @param {number} durationMs */
function stopTimer(durationMs) {
  clearInterval(timerId);
  $('rec-label').textContent = 'Recorded';
  $('timer').textContent = clock(durationMs);
}

/** @param {string} text */
function showTag(text) {
  $('stage-tag').textContent = text;
  $('stage-tag').hidden = false;
}

// ---------- Handoff to the cheat log (the other half) ----------
// The cheat log listens for these two events and calls proctor.seekTo().
// startedAt is a performance.now() value, so an event at performance.now() = x
// happened (x - startedAt) ms into the recording.
/** @param {string} name @param {object} detail */
function announce(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

window.proctor = {
  get recording() { return startedAt !== null; },
  get startedAt() { return startedAt; },
  seekTo(seconds) {
    const v = $('screen-video');
    v.currentTime = Math.max(0, seconds);
    v.pause();
  },
};

// ---------- Pre-start check: camera and mic are required ----------
async function preflight() {
  $('record').disabled = true;
  setStatus('Asking for camera and microphone…', 'checking');
  try {
    cameraStream = await requestCameraAndMic();
    $('camera-preview').srcObject = cameraStream;
    $('check-camera').dataset.ok = 'true';
    $('check-mic').dataset.ok = 'true';
    setStatus('Camera and microphone connected. Press Record to share your screen and begin.', 'ready');
    $('record').disabled = false;
  } catch (err) {
    $('check-camera').dataset.ok = 'false';
    $('check-mic').dataset.ok = 'false';
    setStatus(err.message, 'error');
  }
}
preflight();

// ---------- Recording ----------
$('record').addEventListener('click', async () => {
  $('record').disabled = true;
  $('playback').hidden = true;
  recorder = new SessionRecorder();
  try {
    // No live preview of the screen: showing the shared screen on that same
    // screen records itself over and over (a "hall of mirrors").
    await recorder.start(cameraStream);
    startedAt = performance.now();
    $('stage-empty').hidden = true;
    $('stage-live').hidden = false;
    setStage('recording');
    startTimer();
    $('check-screen').dataset.ok = 'true';
    $('check-screen').textContent = 'Screen';
    recorder.onScreenEnded(() => stop());
    window.__tracks = recorder.trackSummary(); // read by the tests
    setStatus('Recording', 'recording');
    $('stop').disabled = false;
    window.cheatLog?.start(); // Max's cheat log: time zero is this moment
    announce('recording:started', { startedAt, wallClock: Date.now() });
  } catch (err) {
    const msg = err.name === 'NotAllowedError' ? 'Screen sharing was cancelled. Press Record and choose your entire screen.' : err.message;
    setStatus(msg, 'error');
    $('record').disabled = false;
  }
});

$('stop').addEventListener('click', () => stop());

async function stop() {
  if ($('stop').disabled) return;
  $('stop').disabled = true;
  const durationMs = performance.now() - startedAt;
  window.cheatLog?.stop();
  startedAt = null;
  stopTimer(durationMs);
  setStatus('Saving…', 'saving');
  setStage('review');
  const { screenBlob, cameraBlob } = await recorder.stop();
  $('camera-preview').srcObject = null;
  $('stage-live').hidden = true;
  $('camera-preview').hidden = true;
  $('camera-video').hidden = false;
  await showPlayback(screenBlob, cameraBlob);
  showTag('Playback');
  // One recording per page load, to match the cheat log (see Max's SPEC.md).
  setStatus('Stopped. Refresh the page to record again.', 'stopped');
  announce('recording:stopped', { durationMs });
}

// ---------- Playback ----------
/** @param {Blob} screenBlob @param {Blob} cameraBlob */
async function showPlayback(screenBlob, cameraBlob) {
  const main = $('screen-video');
  const cam = $('camera-video');
  main.src = URL.createObjectURL(screenBlob);
  cam.src = URL.createObjectURL(cameraBlob);
  $('playback').hidden = false;
  await Promise.all([fixDuration(main), fixDuration(cam)]);

  // The camera recording carries the microphone, so keep it in step with the screen.
  const sync = () => {
    if (Math.abs(cam.currentTime - main.currentTime) > 0.3) cam.currentTime = main.currentTime;
  };
  main.onplay = () => { sync(); cam.play(); };
  main.onpause = () => cam.pause();
  main.onseeked = sync;
  main.ontimeupdate = sync;
}
