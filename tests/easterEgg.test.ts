import { describe, expect, it } from 'vitest';
import { EASTER_EGG_TRIGGER_SECONDS } from '../src/config/constants.ts';
import { DarkEasterEggTracker, isTrackVolumeZero } from '../src/game/easterEgg.ts';

describe('Dark high-velocity easter egg tracker', () => {
  it('triggers once after 1 minute of Hard gameplay at 0% track volume', () => {
    const tracker = new DarkEasterEggTracker();
    const dt = 0.02;
    const stepsForOneMinute = Math.round(EASTER_EGG_TRIGGER_SECONDS / dt);

    let triggeredAtStep = -1;
    for (let step = 1; step <= stepsForOneMinute; step += 1) {
      if (tracker.update(dt, 'hard', 0, 'running')) {
        triggeredAtStep = step;
      }
    }

    expect(triggeredAtStep).toBe(stepsForOneMinute);
    expect(tracker.triggered).toBe(true);

    // Must not re-trigger on subsequent frames in the same run
    expect(tracker.update(dt, 'hard', 0, 'running')).toBe(false);
    expect(tracker.update(dt, 'hard', 1, 'running')).toBe(false);

    // Resetting prepares tracker for a new run
    tracker.reset();
    expect(tracker.triggered).toBe(false);
    expect(tracker.mutedElapsedSeconds).toBe(0);
  });

  it('does not trigger on Easy or Normal difficulties even at 0% volume', () => {
    for (const diff of ['easy', 'normal'] as const) {
      const tracker = new DarkEasterEggTracker();
      for (let i = 0; i < 4000; i += 1) {
        expect(tracker.update(0.02, diff, 0, 'running')).toBe(false);
      }
      expect(tracker.triggered).toBe(false);
    }
  });

  it('does not trigger when volume is above 0% and resets timer if unmuted early', () => {
    const tracker = new DarkEasterEggTracker();

    // Play 50 seconds muted
    for (let i = 0; i < 2500; i += 1) {
      expect(tracker.update(0.02, 'hard', 0, 'running')).toBe(false);
    }
    expect(tracker.mutedElapsedSeconds).toBeCloseTo(50, 2);

    // Unmute briefly -> resets accumulated muted time
    expect(tracker.update(0.02, 'hard', 0.25, 'running')).toBe(false);
    expect(tracker.mutedElapsedSeconds).toBe(0);

    // Re-mute for 15 seconds (not enough for full minute)
    for (let i = 0; i < 750; i += 1) {
      expect(tracker.update(0.02, 'hard', 0, 'running')).toBe(false);
    }
    expect(tracker.triggered).toBe(false);
  });

  it('never triggers when run status is crashed or victory', () => {
    const tracker = new DarkEasterEggTracker();
    for (let i = 0; i < 2999; i += 1) {
      expect(tracker.update(0.02, 'hard', 0, 'running')).toBe(false);
    }

    expect(tracker.update(0.02, 'hard', 0, 'crashed')).toBe(false);
    expect(tracker.update(0.02, 'hard', 0, 'victory')).toBe(false);
    expect(tracker.triggered).toBe(false);
  });

  it('detects 0% volume cleanly with percentage rounding', () => {
    expect(isTrackVolumeZero(0)).toBe(true);
    expect(isTrackVolumeZero(-0.1)).toBe(true);
    expect(isTrackVolumeZero(0.004)).toBe(true);
    expect(isTrackVolumeZero(0.01)).toBe(false);
    expect(isTrackVolumeZero(0.72)).toBe(false);
    expect(isTrackVolumeZero(1)).toBe(false);
  });
});
