# SPEC: Cheat log (Level 1)

Status: DRAFT, not yet approved.

## Goal
Record when someone pastes or leaves the tab during a recorded session, and show those moments on a timeline. This is one piece of a prototype; the recorder is built separately by Jay Jay. "Coding" in this project means labeling text with a codebook, not programming.

## Interface (its own file, same page as the recorder)
The logger is exposed on the page as `window.cheatLog`, with these three functions. The recorder calls them as `window.cheatLog?.start()` and `window.cheatLog?.stop()`, so the name must match exactly.
- `start()`: sets time zero and begins watching. Works once per page load; later calls are ignored. Refresh the page for a new recording. Called when recording actually begins.
- `stop()`: stops watching.
- `getEvents()`: returns the events, oldest first.

The timeline is drawn inside `<div id="timeline">` on the recorder's page (named in Jay Jay's recorder spec).

## Inputs and outputs
Inputs: paste events anywhere on the page, and the browser's page visibility changes.

Outputs, with times in milliseconds since `start()`:
- `{ type: "paste", timeMs, chars }`
- `{ type: "away", timeMs, endMs, durationMs }` (`timeMs` is when the tab was left, `endMs` when it was shown again)

A timeline shows a paste as a marker with its character count, and an away event as one bar from its beginning to its end, labeled with both times and the time away. Clicking an event jumps the recording to that moment, using the recorder's `window.proctor.seekTo(seconds)`. For an away event it jumps to its beginning.

The log is kept in memory only. Keep storage inside the logger so it can be changed later.

## Acceptance checks (each has an automated test)
1. Pasting 25 characters after `start()` adds one paste event with `chars: 25`, and the pasted text appears nowhere in the log.
2. Hiding the page and showing it again adds one away event with the correct `timeMs`, `endMs` and `durationMs`.
3. Nothing is logged before `start()` or after `stop()`.
4. Calling `start()` again, during or after a recording, changes nothing.
5. The timeline shows every event in time order with its detail; an away event shows its beginning and end. Clicking an event calls `window.proctor.seekTo` with that event's time in seconds.

Tests simulate browser events. Also try a real paste and tab switch by hand before the demo.

## Edge cases
- `stop()` while the page is hidden: the away event ends at the stop time.
- Zero-length or non-text paste: logged with `chars: 0`.
- A refresh or closed tab loses the log.

## Not included
Recording and playback, a Clear button, saving pasted text, AI detection, a backend or database.

## Limits
These are browser signals, not proof of AI use. Switching to another app may not hide the page. Other devices, and pastes in other tabs or inside embedded frames, are not seen.

## Pending with Jay Jay
- His recorder already calls `window.cheatLog?.start()` and `?.stop()` (his branch, 2026-12-06). Not yet tried against the real logger.
- His page offers `window.proctor.seekTo(seconds)`, used for click-to-jump (decided 2026-12-06).
- Who builds the combined page.
- Language and test tools (proposed: plain JavaScript).
