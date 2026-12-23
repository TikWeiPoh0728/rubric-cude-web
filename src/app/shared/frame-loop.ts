/**
 * One requestAnimationFrame loop for every animated layer of a page, instead of one loop per layer.
 * Layers subscribe a function that is called once per frame with the frame time (ms). The loop
 * stops by itself when nobody is subscribed.
 */
type FrameTask = (now: number) => void;

class FrameLoop {
  private readonly tasks = new Set<FrameTask>();
  private raf = 0;

  /** Starts calling `task` every frame. Returns the function that stops it. */
  add(task: FrameTask): () => void {
    this.tasks.add(task);
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
    return () => {
      this.tasks.delete(task);
    };
  }

  private readonly tick = (now: number): void => {
    this.raf = 0;
    for (const task of this.tasks) task(now);
    if (this.tasks.size > 0) this.raf = requestAnimationFrame(this.tick);
  };
}

export const frameLoop = new FrameLoop();
