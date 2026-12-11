// Cheat log: records pastes and away-from-tab moments. See SPEC.md.
// Exposed as window.cheatLog = { start, stop, getEvents }.

let events = [];
let t0 = 0;
let running = false;
let used = false; // start() works once per page load
let awayStart = null; // timeMs when the page became away, or null
let awayNow = false; // whether the page is away right now

const now = () => Math.round(performance.now() - t0);

// Every event goes through here, so storage can change in one place.
function record(event) {
  events.push(event);
}

function closeAway(endMs) {
  if (awayStart === null) return;
  record({
    type: "away",
    timeMs: awayStart,
    endMs,
    durationMs: endMs - awayStart,
  });
  awayStart = null;
}

// Away means the page is hidden, or the window has lost focus (for example a window beside the page).
const isAway = () => document.visibilityState === "hidden" || !document.hasFocus();

// Every away signal calls this. It acts only when the away state changes, so one event covers both signals.
function updateAway() {
  const away = isAway();
  if (away === awayNow) return;
  awayNow = away;
  if (away) awayStart = now();
  else closeAway(now());
}

// Each entry: [target, event name, handler]. Add new event sources here.
/** @type {Array<[EventTarget, string, (e: any) => void]>} */
const listeners = [
  [
    document,
    "paste",
    (e) => {
      // Only the length is kept; the pasted text is never stored.
      const text = e.clipboardData?.getData?.("text") ?? "";
      record({ type: "paste", timeMs: now(), chars: text.length });
    },
  ],
  [document, "visibilitychange", updateAway],
  [window, "blur", updateAway],
  [window, "focus", updateAway],
];

function start() {
  if (used) return;
  used = true;
  running = true;
  t0 = performance.now();
  awayNow = isAway();
  if (awayNow) awayStart = 0; // already away at start(): the away begins at time zero
  for (const [target, name, handler] of listeners) {
    target.addEventListener(name, handler, true);
  }
}

function stop() {
  if (!running) return;
  running = false;
  for (const [target, name, handler] of listeners) {
    target.removeEventListener(name, handler, true);
  }
  closeAway(now()); // page hidden at stop: away ends at the stop time
}

function getEvents() {
  return events.map((e) => ({ ...e }));
}

window.cheatLog = { start, stop, getEvents };
