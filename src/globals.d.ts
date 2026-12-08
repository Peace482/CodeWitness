// Things the page adds to `window`, so the type checker knows about them.
interface CheatLog {
  start(): void;
  stop(): void;
  getEvents(): Array<
    | { type: 'paste'; timeMs: number; chars: number }
    | { type: 'away'; timeMs: number; endMs: number; durationMs: number }
  >;
}

interface Window {
  /** Handoff for the cheat log's timeline. */
  proctor: { readonly recording: boolean; readonly startedAt: number | null; seekTo(seconds: number): void };
  /** Max's cheat log, if it is on the page. */
  cheatLog?: CheatLog;
  /** Read by the tests: which tracks are live once recording starts. */
  __tracks?: { screen: string[]; camera: string[] };
}
