// Timeline for the cheat log (SPEC.md, acceptance check 5).
// Draws into <div id="timeline"> when the recorder fires recording:stopped.
// Plain ES module, no dependencies.

const MAX_TICKS = 8; // most axis labels we want on the track
const TICK_STEPS_MS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].map((s) => s * 1000);
const MAX_LANES = 3; // rows of items before the rest collapse into one "+N" button
const GAP_PCT = 8; // minimum space between items, in % of track width
const MIN_BAR_PCT = 1.5; // shortest visible away bar, in % of track width
const BAR_GAP_PCT = 0.5; // minimum space between two away bars in the same row, in % of track width
const ROW_EM = 2.6; // height of one row of items
const PIN_GAP_EM = 0.4; // space kept between a pin's label and a bar in the lane above
const EDGE_PCT = 85; // items starting past this point hang to the left of their time
const NOTE = "Browser signals, not proof of AI use.";

const STYLE = `
.cw-tl { font-family: inherit; color: #222; }
.cw-tl-summary { margin: 0; font-weight: 600; }
.cw-tl-note { margin: 0.2em 0 0.8em; font-size: 0.85em; color: #666; }
.cw-tl-stage { position: relative; }
.cw-tl-base { position: relative; height: 2.4em; border-top: 1px solid #888; }
.cw-tl-tick { position: absolute; top: 0; width: 0; height: 0; }
.cw-tl-tick::before { content: ""; position: absolute; left: 0; top: -0.35em; height: 0.35em; border-left: 1px solid #888; }
.cw-tl-tick-label { position: absolute; left: 0; top: 0.2em; font-size: 0.8em; color: #666; white-space: nowrap; }
.cw-tl-item { position: absolute; margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; white-space: nowrap; cursor: pointer; }
.cw-tl-pin { margin-left: -1px; }
.cw-tl-pin.cw-tl-right { transform: translateX(-100%); margin-left: 1px; }
.cw-tl-pin { display: flex; flex-direction: column; align-items: flex-start; }
.cw-tl-pin.cw-tl-right { align-items: flex-end; }
.cw-tl-label { font-size: 0.8em; line-height: 1.2; padding: 0 0.2em; }
.cw-tl-stem { flex: 1; width: 0; border-left: 2px solid #333; }
.cw-tl-bar { height: 1.5em; box-sizing: border-box; padding: 0 0.3em; border: 1px solid #777; background: repeating-linear-gradient(45deg, #c8c8c8 0 4px, #ededed 4px 8px); font-size: 0.8em; line-height: 1.4em; overflow: hidden; }
.cw-tl-more { height: 1.4em; box-sizing: border-box; padding: 0 0.3em; border: 1px dashed #555; background: #fff; font-size: 0.8em; line-height: 1.3em; }
.cw-tl-tip { display: none; position: absolute; top: 0; padding: 0.25em 0.5em; border-radius: 4px; background: #222; color: #fff; font-size: 0.8em; white-space: nowrap; pointer-events: none; z-index: 1; }
.cw-tl-tip.cw-tl-tip-on { display: block; }
.cw-tl-item.cw-tl-selected, .cw-tl-list button.cw-tl-selected { background: #222; color: #fff; font-weight: 700; outline: none; }
.cw-tl-pin.cw-tl-selected { background: none; color: inherit; font-weight: inherit; }
.cw-tl-pin.cw-tl-selected .cw-tl-label { background: #222; color: #fff; font-weight: 700; }
.cw-tl-list { margin: 0.8em 0 0; padding-left: 1.4em; }
.cw-tl-list button { margin: 0; padding: 0.1em 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; text-decoration: underline; cursor: pointer; }
.cw-tl-item:focus-visible, .cw-tl-list button:focus-visible { outline: 2px dotted #222; outline-offset: 2px; }
`;

// ---- Text ----

// m:ss, seconds floored, minutes not capped.
function formatTime(ms) {
  const sec = Math.floor(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

// "8 s" under a minute, otherwise m:ss.
function formatDuration(ms) {
  const sec = Math.floor(ms / 1000);
  return sec < 60 ? `${sec} s` : formatTime(ms);
}

// Time away as shown: the difference between its two shown (whole-second) times,
// so the numbers always add up. The stored milliseconds are not changed.
function shownAwayMs(event) {
  return (Math.floor(event.endMs / 1000) - Math.floor(event.timeMs / 1000)) * 1000;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// Full detail for one event, used in the list and in tooltips.
function describe(event) {
  if (event.type === "paste") {
    return `Paste at ${formatTime(event.timeMs)}, ${event.chars} chars`;
  }
  return `Away from ${formatTime(event.timeMs)} to ${formatTime(event.endMs)} (${formatDuration(shownAwayMs(event))} away)`;
}

// Full detail for a track item, which may be a "+N" group.
function describeUnit(unit, sorted) {
  if (unit.kind !== "more") return describe(sorted[unit.members[0]]);
  return `${unit.members.length} more: ` + unit.members.map((i) => describe(sorted[i])).join("; ");
}

// Short text drawn on the track itself.
function shortLabel(unit, sorted) {
  if (unit.kind === "more") return `+${unit.members.length}`;
  const event = sorted[unit.members[0]];
  return event.type === "paste" ? `${event.chars} chars` : formatDuration(shownAwayMs(event));
}

// "2 pastes, 1 time away (18 s)"
function summaryText(sorted) {
  if (sorted.length === 0) return "No pastes, no time away";
  const pastes = sorted.filter((e) => e.type === "paste").length;
  const aways = sorted.filter((e) => e.type === "away");
  const pasteText = plural(pastes, "paste");
  if (aways.length === 0) return `${pasteText}, no time away`;
  const total = aways.reduce((sum, e) => sum + shownAwayMs(e), 0);
  return `${pasteText}, ${plural(aways.length, "time")} away (${formatDuration(total)})`;
}

// ---- Positions ----

// Track length: the recording length, or the last event's end if that is later.
function totalLength(sorted, durationMs) {
  const lastEnd = sorted.reduce((max, e) => Math.max(max, e.type === "away" ? e.endMs : e.timeMs), 0);
  return Math.max(Number(durationMs) || 0, lastEnd);
}

// Time as a percentage of the track, clamped to 0-100.
function pctOf(ms, total) {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (ms / total) * 100));
}

// Smallest tick spacing that gives MAX_TICKS labels or fewer.
function chooseStep(total) {
  return TICK_STEPS_MS.find((step) => total / step <= MAX_TICKS) ?? TICK_STEPS_MS[TICK_STEPS_MS.length - 1];
}

function tickTimes(total) {
  const step = chooseStep(total);
  const times = [];
  for (let t = 0; t <= total; t += step) times.push(t);
  return times;
}

// Label alignment near the right edge, so text stays on the track.
function tickTransform(pct) {
  if (pct > EDGE_PCT) return "translateX(-100%)";
  return pct > 0 ? "translateX(-50%)" : "none";
}

// Tooltip alignment: centred, but kept inside the track at both ends.
function tipTransform(pct) {
  if (pct < 12) return "none";
  if (pct > 88) return "translateX(-100%)";
  return "translateX(-50%)";
}

// ---- Lanes ----

// Turn sorted events into items with a left/right position (%) and a lane.
function toItems(sorted, total) {
  return sorted.map((event, index) => {
    const isAway = event.type === "away";
    const pct = isAway ? Math.min(pctOf(event.timeMs, total), 100 - MIN_BAR_PCT) : pctOf(event.timeMs, total);
    const endPct = isAway ? Math.max(pctOf(event.endMs, total), pct + MIN_BAR_PCT) : pct;
    return { kind: event.type, members: [index], pct, endPct, lane: -1 };
  });
}

// Put each item in the first lane where it does not crowd the item before it.
// Returns the items that did not fit in any lane.
function assignLanes(items, firstLane = 0) {
  const laneEnds = []; // right edge of the last item in each lane, in %
  const overflow = [];
  for (const item of items) {
    let lane = laneEnds.findIndex((end) => item.pct >= end + GAP_PCT);
    if (lane === -1 && laneEnds.length < MAX_LANES) lane = laneEnds.push(0) - 1;
    if (lane === -1) {
      overflow.push(item);
      continue;
    }
    item.lane = firstLane + lane;
    laneEnds[lane] = item.endPct;
  }
  return overflow;
}

// Away bars go in their own rows and are never grouped. A bar takes the first row where it does not touch
// the bar before it. Returns how many rows were used.
function assignBarRows(bars) {
  const rowEnds = []; // right edge of the last bar in each row, in %
  for (const bar of bars) {
    let row = rowEnds.findIndex((end) => bar.pct >= end + BAR_GAP_PCT);
    if (row === -1) row = rowEnds.push(0) - 1;
    bar.lane = row;
    rowEnds[row] = bar.endPct;
  }
  return rowEnds.length;
}

// One "+N" item standing in for the pastes that did not fit. Only pastes are ever grouped.
function moreUnit(overflow, lane) {
  const first = overflow[0];
  return {
    kind: "more",
    members: overflow.flatMap((item) => item.members),
    pct: first.pct,
    endPct: first.pct,
    lane,
  };
}

// Bars take the lowest rows, pins sit above them, and "+N" sits above the pins.
function placeUnits(items) {
  const bars = items.filter((item) => item.kind === "away");
  const pins = items.filter((item) => item.kind !== "away");
  const barRows = assignBarRows(bars);
  const overflow = assignLanes(pins, barRows);
  const units = items.filter((item) => item.lane !== -1);
  if (overflow.length > 0) units.push(moreUnit(overflow, barRows + MAX_LANES));
  return units;
}

// ---- DOM ----

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Mark the item for `index` as selected, on the track and in the list.
function highlight(controls, index) {
  for (const control of controls) {
    const on = control.members.includes(index);
    control.el.classList.toggle("cw-tl-selected", on);
    control.el.setAttribute("aria-pressed", String(on));
  }
}

function showTip(tip, unit, sorted) {
  tip.textContent = describeUnit(unit, sorted);
  tip.style.left = `${unit.pct}%`;
  tip.style.transform = tipTransform(unit.pct);
  tip.classList.add("cw-tl-tip-on");
}

function hideTip(tip) {
  tip.classList.remove("cw-tl-tip-on");
}

function makeTick(t, total) {
  const pct = pctOf(t, total);
  const tick = el("span", "cw-tl-tick");
  tick.style.left = `${pct}%`;
  const label = el("span", "cw-tl-tick-label", formatTime(t));
  label.style.transform = tickTransform(pct);
  tick.append(label);
  return tick;
}

// Give a pin, bar or "+N" its look: pins are a label over a stem, bars are shaded boxes.
function fillItem(btn, unit, sorted) {
  if (unit.kind === "paste") {
    btn.classList.add("cw-tl-pin");
    btn.style.height = `${ROW_EM - PIN_GAP_EM}em`;
    if (unit.pct > EDGE_PCT) btn.classList.add("cw-tl-right");
    btn.append(el("span", "cw-tl-label", shortLabel(unit, sorted)), el("span", "cw-tl-stem"));
  } else if (unit.kind === "away") {
    btn.classList.add("cw-tl-bar");
    btn.style.width = `${unit.endPct - unit.pct}%`;
    btn.textContent = shortLabel(unit, sorted);
  } else {
    btn.classList.add("cw-tl-more");
    btn.textContent = shortLabel(unit, sorted);
  }
}

// Tooltip on hover and keyboard focus; click seeks and highlights.
function makeItem(unit, ctx) {
  const btn = el("button", "cw-tl-item");
  btn.type = "button";
  btn.setAttribute("aria-label", describeUnit(unit, ctx.sorted));
  btn.style.left = `${unit.pct}%`;
  // A percentage of the stage, not em: pins and bars have different font sizes, so an em offset puts them in different slots.
  btn.style.bottom = `${(unit.lane / ctx.rows) * 100}%`;
  fillItem(btn, unit, ctx.sorted);

  btn.addEventListener("mouseenter", () => showTip(ctx.tip, unit, ctx.sorted));
  btn.addEventListener("focus", () => showTip(ctx.tip, unit, ctx.sorted));
  btn.addEventListener("mouseleave", () => hideTip(ctx.tip));
  btn.addEventListener("blur", () => hideTip(ctx.tip));
  btn.addEventListener("click", () => ctx.pick(unit));

  ctx.controls.push({ el: btn, members: unit.members });
  return btn;
}

function buildTrack(units, total, ctx) {
  const track = el("div", "cw-tl-track");
  const stage = el("div", "cw-tl-stage");
  const rows = units.reduce((max, unit) => Math.max(max, unit.lane + 1), 0);
  stage.style.height = `${rows * ROW_EM}em`;
  ctx.rows = rows;

  ctx.tip = el("div", "cw-tl-tip");
  ctx.tip.setAttribute("role", "tooltip");
  stage.append(ctx.tip);
  for (const unit of units) stage.append(makeItem(unit, ctx));

  const base = el("div", "cw-tl-base");
  for (const t of tickTimes(total)) base.append(makeTick(t, total));

  track.append(stage, base);
  return track;
}

// Compact list of every event, in time order. Same click behaviour as the track.
function buildList(ctx) {
  const list = el("ol", "cw-tl-list");
  ctx.sorted.forEach((event, index) => {
    const btn = el("button", null, describe(event));
    btn.type = "button";
    btn.addEventListener("click", () => ctx.pick({ members: [index] }));
    ctx.controls.push({ el: btn, members: [index] });
    list.append(el("li"));
    list.lastElementChild.append(btn);
  });
  return list;
}

// Seek on click: the item's start time, in seconds.
function makePick(sorted, controls) {
  return (unit) => {
    const first = unit.members[0];
    window.proctor?.seekTo?.(sorted[first].timeMs / 1000);
    highlight(controls, first);
  };
}

function injectStyle() {
  if (document.getElementById("cw-tl-style")) return;
  const style = el("style");
  style.id = "cw-tl-style";
  style.textContent = STYLE;
  document.head.append(style);
}

function render(root, events, durationMs) {
  injectStyle();
  const sorted = [...events].sort((a, b) => a.timeMs - b.timeMs);
  const total = totalLength(sorted, durationMs);
  const units = placeUnits(toItems(sorted, total));
  const controls = [];
  const ctx = { sorted, controls, pick: makePick(sorted, controls), tip: null, rows: 0 };

  const wrap = el("div", "cw-tl");
  wrap.append(el("p", "cw-tl-summary", summaryText(sorted)), el("p", "cw-tl-note", NOTE));
  wrap.append(buildTrack(units, total, ctx));
  if (sorted.length > 0) wrap.append(buildList(ctx));
  root.replaceChildren(wrap);
}

function onRecordingStopped(event) {
  const root = document.getElementById("timeline");
  if (!root) return; // no timeline on this page
  const events = window.cheatLog?.getEvents?.() ?? [];
  render(root, events, event.detail?.durationMs);
}

window.addEventListener("recording:stopped", onRecordingStopped);
