# SPEC: Cheat log (Level 1)

Status: approved by the client on 2026-12-06.

## Goal
Record when someone pastes, or leaves the page (switches tab, or clicks into another window), during a recorded session, and show those moments on a timeline. This is one piece of a prototype; the recorder is built separately by Jay Jay. "Coding" in this project means labeling text with a codebook, not programming.

## Interface (its own file, same page as the recorder)
The logger is exposed on the page as `window.cheatLog`, with these three functions. The recorder calls them as `window.cheatLog?.start()` and `window.cheatLog?.stop()`, so the name must match exactly.
- `start()`: sets time zero and begins watching. Works once per page load; later calls are ignored. Refresh the page for a new recording. Called when recording actually begins.
- `stop()`: stops watching.
- `getEvents()`: returns the events, oldest first.

The timeline is drawn inside `<div id="timeline">` on the recorder's page (named in Jay Jay's recorder spec).

## Inputs and outputs
Inputs: paste events anywhere on the page, the browser's page visibility changes, and the window gaining or losing focus.

Outputs, with times in milliseconds since `start()`:
- `{ type: "paste", timeMs, chars }`
- `{ type: "away", timeMs, endMs, durationMs }` (`timeMs` is when the page was first left, `endMs` when it was both shown and in focus again)

The page counts as away when it is hidden or the window has lost focus. One away event covers both, so a tab switch that triggers both signals is logged once.

A timeline shows a paste as a marker with its character count, and an away event as one bar from its beginning to its end, labeled with both times and the time away. Clicking an event jumps the recording to that moment, using the recorder's `window.proctor.seekTo(seconds)`. For an away event it jumps to its beginning.

As built in `src/timeline.js`: a one-line summary sits above the track (for example "2 pastes, 1 time away (18 s)", or "No pastes, no time away" with no events), followed by the note "Browser signals, not proof of AI use." Below the track is a list of every event in time order, each clickable in the same way as its item on the track. Times are shown in whole seconds, and the time away is the difference between its two shown times, so they always add up.

The log is kept in memory only. Keep storage inside the logger so it can be changed later.

## Acceptance checks (each has an automated test)
1. Pasting 25 characters after `start()` adds one paste event with `chars: 25`, and the pasted text appears nowhere in the log.
2. Hiding the page and showing it again adds one away event with the correct `timeMs`, `endMs` and `durationMs`.
3. Nothing is logged before `start()` or after `stop()`.
4. Calling `start()` again, during or after a recording, changes nothing.
5. The timeline shows every event in time order with its detail; an away event shows its beginning and end. Clicking an event calls `window.proctor.seekTo` with that event's time in seconds.
6. Clicking into a window beside the page shows up as time away: when the window loses focus after `start()` and gets it back, one away event is logged with the correct `timeMs`, `endMs` and `durationMs`. If the page is also hidden in between, it is still one event, from the first signal to the last.

Tests simulate browser events. Also try a real paste and tab switch by hand before the demo.

## Edge cases
- `stop()` while the page is hidden or the window is unfocused: the away event ends at the stop time.
- `start()` while the page is already hidden or unfocused: the away begins at `start()` (time zero) and ends when the page is both shown and in focus again, or at `stop()`. One away event covers it.
- Zero-length or non-text paste: logged with `chars: 0`.
- A refresh or closed tab loses the log.

## Not included
Recording and playback, a Clear button, saving pasted text, AI detection, a backend or database.

## Limits
These are browser signals, not proof of AI use. Switching to another app may not hide the page, but it usually takes focus away, which is counted as away. Moving focus to the browser's own controls (address bar, menus, developer tools, the Stop sharing bar, file or print dialogs) may also be counted as away. Right after Record, the screen picker and the browser's "sharing your screen" notification may hold focus, so the time until the page is in focus again can be logged as away, starting at time zero. Other devices, and pastes in other tabs or inside embedded frames, are not seen.

## Pending with Jay Jay
- His recorder already calls `window.cheatLog?.start()` and `?.stop()` (his branch, 2026-12-06). Not yet tried against the real logger.
- His page offers `window.proctor.seekTo(seconds)`, used for click-to-jump (decided 2026-12-06).
- Who builds the combined page.
- Language and test tools (proposed: plain JavaScript).

---

# SPEC: Recorder (Level 1)

Status: DRAFT, not yet approved. Built by Jay Jay.

## Goal
Record the coder's entire screen, camera and microphone during a session, and play the session back after Stop. The cheat log above runs on the same page and is started and stopped by the recorder.

## Interface
- Calls the cheat log's `start()` the moment recording begins and `stop()` when it ends. The cheat log is expected at `window.cheatLog` (name to confirm).
- Announces `recording:started` (`{ startedAt }`, a `performance.now()` value) and `recording:stopped` (`{ durationMs }`) on `window`.
- `proctor.seekTo(seconds)` moves the playback to that second, for clicking an event on the timeline.
- The timeline mounts in `<div id="timeline">`.

## Inputs and outputs
Inputs: the camera and microphone (asked for as the page opens) and the entire screen (chosen when Record is pressed).

Outputs: a screen recording and a camera-plus-microphone recording, started and stopped together, played back in sync after Stop. Recordings are kept in the browser only.

## Acceptance checks (each has an automated test)
1. Record captures screen, camera and mic together; a recording indicator with a running timer stays visible, and the live screen is not shown (showing it would record itself over and over).
2. Stop gives a playable recording with a real length.
3. Camera and screen playback stay in sync within 0.3 s after a jump.
4. The cheat log can plug in: the two events fire, and `proctor.seekTo()` moves the playback.
5. Ending the share from the browser's own "Stop sharing" stops cleanly and still shows playback.
6. One recording per page; the cheat log's `start()` and `stop()` are called; after Stop the page says to refresh to record again.
7. The page asks for camera and mic as it opens; Record stays off until both are connected.
8. A blocked or missing camera or mic is explained in plain language, and Record stays off.
9. http://localhost:8080 serves the page on Windows, Mac and Linux; CI runs on Linux and Windows.

Tests use Chrome's fake camera and microphone and a synthetic screen. Also run a real session by hand before the demo (done on Windows on 2026-12-06).

## Edge cases
- The coder shares a window or tab instead of the entire screen: not yet rejected (next level).
- A crash or closed tab loses the recording (no chunked upload yet).

## Not included
Uploading or storing recordings, chunked saving, low frame rate, pause, whole-screen enforcement, a separate reviewer page.

## Limits
Chrome and Edge on a computer. Phones cannot share their screen.
