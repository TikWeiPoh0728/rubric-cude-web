import { describe, expect, it } from 'vitest';
import { QualityGovernor } from './quality-governor';

/** Feeds `count` frames of `ms` each; returns how many times the level changed. */
function feed(governor: QualityGovernor, ms: number, count: number): number {
  let changes = 0;
  for (let i = 0; i < count; i++) if (governor.update(ms)) changes++;
  return changes;
}

describe('QualityGovernor', () => {
  it('stays at the best level on a device that holds 60 fps', () => {
    const g = new QualityGovernor(3);
    expect(feed(g, 16.7, 2000)).toBe(0);
    expect(g.level).toBe(0);
  });

  it('does not judge the first frames, however slow', () => {
    const g = new QualityGovernor(3);
    expect(feed(g, 60, 89)).toBe(0);
    expect(g.level).toBe(0);
  });

  it('steps down once, after the settle time, when frames are slow', () => {
    const g = new QualityGovernor(3);
    expect(feed(g, 40, 90)).toBe(1);
    expect(g.level).toBe(1);
  });

  it('waits again after a change before dropping the next level', () => {
    const g = new QualityGovernor(3);
    feed(g, 40, 90);
    expect(feed(g, 40, 89)).toBe(0);
    expect(feed(g, 40, 1)).toBe(1);
    expect(g.level).toBe(2);
  });

  it('stops at the lowest quality and never goes back up', () => {
    const g = new QualityGovernor(2);
    feed(g, 40, 1000);
    expect(g.level).toBe(2);
    feed(g, 8, 1000);
    expect(g.level).toBe(2);
  });

  it('ignores stalls such as a hidden tab coming back', () => {
    const g = new QualityGovernor(3);
    feed(g, 16.7, 200);
    expect(feed(g, 4000, 50)).toBe(0);
    expect(g.level).toBe(0);
  });

  it('is not fooled by a few slow frames among fast ones', () => {
    const g = new QualityGovernor(3);
    for (let i = 0; i < 600; i++) g.update(i % 20 === 0 ? 70 : 16.7);
    expect(g.level).toBe(0);
  });
});
