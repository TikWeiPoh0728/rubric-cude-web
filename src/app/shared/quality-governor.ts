/**
 * Watches frame times and steps quality DOWN when the device cannot keep up. It never steps back
 * up (that would make a borderline device flip between levels). Level 0 is the best quality.
 *
 * Feed it the time between two rendered frames (ms) with `update`; it returns true when the level
 * just changed, and `level` is the new one.
 */
export interface GovernorOptions {
  /** Frames to ignore at the start (and after each change), while things settle. */
  settleFrames: number;
  /** Average frame time (ms) above which quality drops. 26 ms is below about 38 fps. */
  slowMs: number;
  /** A gap longer than this (ms) is a stall (tab switched, scrolled away), not a slow frame. */
  stallMs: number;
  /** How quickly the average follows new frames, 0..1. */
  smoothing: number;
}

const DEFAULTS: GovernorOptions = { settleFrames: 90, slowMs: 26, stallMs: 250, smoothing: 0.05 };

export class QualityGovernor {
  level = 0;

  private readonly options: GovernorOptions;
  private average = 0;
  private frames = 0;

  constructor(
    /** The highest level number (the lowest quality). */
    private readonly maxLevel: number,
    options: Partial<GovernorOptions> = {},
  ) {
    this.options = { ...DEFAULTS, ...options };
  }

  update(frameMs: number): boolean {
    if (frameMs <= 0 || frameMs > this.options.stallMs) return false;
    this.average = this.average === 0 ? frameMs : this.average + (frameMs - this.average) * this.options.smoothing;
    this.frames++;
    if (this.level >= this.maxLevel) return false;
    if (this.frames < this.options.settleFrames || this.average <= this.options.slowMs) return false;

    this.level++;
    this.frames = 0;
    this.average = 0;
    return true;
  }
}
