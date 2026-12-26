/** What the timer page and the scramble worker say to each other (docs/timer.md §6). */

export interface ScrambleRequest {
  /** How many scrambles to send back. */
  count: number;
}

export type ScrambleResponse =
  { type: 'scramble'; moves: string } | { type: 'error'; message: string };
