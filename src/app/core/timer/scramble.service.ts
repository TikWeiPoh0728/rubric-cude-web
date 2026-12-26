import { Injectable, OnDestroy, computed, signal } from '@angular/core';
import type { ScrambleRequest, ScrambleResponse } from './scramble-protocol';

/** How many scrambles to keep ahead, so nobody ever waits between solves. */
const QUEUE_SIZE = 3;

/**
 * Keeps a few random-state scrambles ready (docs/timer.md §6). The first one takes a
 * couple of seconds, while the worker builds its tables; after that the queue is topped up
 * while the user is solving, so `next()` always returns at once.
 */
@Injectable({ providedIn: 'root' })
export class ScrambleService implements OnDestroy {
  private worker: Worker | null = null;
  private pending = 0;

  private readonly queue = signal<readonly string[]>([]);
  private readonly failure = signal<string | null>(null);

  /** True once at least one scramble is in hand. */
  readonly ready = computed(() => this.queue().length > 0);
  /** Set when the worker could not be started or threw; the page then falls back. */
  readonly error = this.failure.asReadonly();

  /** Starts the worker and fills the queue. Safe to call more than once. */
  start(): void {
    if (this.worker !== null || this.failure() !== null) return;
    try {
      const worker = new Worker(new URL('./scramble.worker', import.meta.url), { type: 'module' });
      worker.addEventListener('message', ({ data }: MessageEvent<ScrambleResponse>) => {
        if (data.type === 'error') {
          this.failure.set(data.message);
          return;
        }
        this.pending = Math.max(0, this.pending - 1);
        this.queue.update((queue) => [...queue, data.moves]);
      });
      worker.addEventListener('error', () => this.failure.set('The scramble worker stopped.'));
      this.worker = worker;
      this.request(QUEUE_SIZE);
    } catch {
      this.failure.set('This browser could not start the scramble worker.');
    }
  }

  /** The next scramble, or null while the queue is still filling. */
  next(): string | null {
    const queue = this.queue();
    if (queue.length === 0) {
      this.request(QUEUE_SIZE);
      return null;
    }
    this.queue.set(queue.slice(1));
    this.request(QUEUE_SIZE - this.queue().length - this.pending);
    return queue[0];
  }

  private request(count: number): void {
    if (this.worker === null || count <= 0) return;
    const message: ScrambleRequest = { count };
    this.pending += count;
    this.worker.postMessage(message);
  }

  ngOnDestroy(): void {
    this.worker?.terminate();
    this.worker = null;
  }
}
