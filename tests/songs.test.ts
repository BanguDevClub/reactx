import { describe, expect, it } from 'vitest';
import {
  computeSongStepActivity,
  getSongById,
  HIDDEN_DARK_SONG,
  HIDDEN_DARK_SONG_ID,
  midiToFreq,
  SONGS,
  type SongPattern,
} from '../src/audio/songs.ts';
import { LEVELS } from '../src/config/levels.ts';

function assertValidSongStructure(song: SongPattern): void {
  // Every track must be strictly longer than 60 seconds (even at 1.15x boost tempo)
  expect(song.durationSeconds).toBeGreaterThan(75);
  expect(song.durationSeconds / 1.15).toBeGreaterThan(60);

  // Array lengths must match compiled song length
  expect(song.kick).toHaveLength(song.length);
  expect(song.snare).toHaveLength(song.length);
  expect(song.hat).toHaveLength(song.length);
  expect(song.bass).toHaveLength(song.length);
  expect(song.bassFx).toHaveLength(song.length);
  expect(song.filterOpen).toHaveLength(song.length);
  expect(song.arp).toHaveLength(song.length);
  expect(song.lead).toHaveLength(song.length);
  expect(song.harmony).toHaveLength(song.length);

  // Verify full structural arrangement sections exist
  const sectionKinds = new Set(song.sections.map((s) => s.kind));
  expect(sectionKinds.has('intro')).toBe(true);
  expect(sectionKinds.has('buildup')).toBe(true);
  expect(sectionKinds.has('silence')).toBe(true);
  expect(sectionKinds.has('drop')).toBe(true);
  expect(sectionKinds.has('chorus')).toBe(true);
  expect(sectionKinds.has('bridge')).toBe(true);

  // Verify silence activity drops low while drop activity stays high
  const silenceSec = song.sections.find((s) => s.kind === 'silence');
  const dropSec = song.sections.find((s) => s.kind === 'drop');
  expect(silenceSec).toBeDefined();
  expect(dropSec).toBeDefined();
  if (silenceSec && dropSec) {
    const silenceEndStep = silenceSec.startStep + silenceSec.stepCount - 1;
    const dropMidStep = dropSec.startStep + Math.min(24, dropSec.stepCount - 1);
    expect(computeSongStepActivity(song, silenceEndStep, 8)).toBeLessThan(0.12);
    expect(computeSongStepActivity(song, dropMidStep, 8)).toBeGreaterThan(0.75);
  }

  // Verify multiple distinct bass effects are used across each track
  const bassEffects = new Set(song.bassFx);
  expect(bassEffects.size).toBeGreaterThanOrEqual(4);

  const kickCount = song.kick.filter((v) => v > 0).length;
  const leadNotes = song.lead.filter((n): n is number => n !== null);
  expect(kickCount).toBeGreaterThanOrEqual(64);
  expect(leadNotes.length).toBeGreaterThanOrEqual(80);
  for (const midi of leadNotes) {
    expect(midiToFreq(midi)).toBeGreaterThan(100);
  }
}

describe('Web Audio 8-bit electro songs', () => {
  it('provides 6 structured tracks longer than 1 minute with distinct happy, industrial, and boss moods', () => {
    expect(SONGS).toHaveLength(6);

    const expectedMoods = ['happy', 'happy', 'industrial', 'industrial', 'boss', 'boss'] as const;

    SONGS.forEach((song, idx) => {
      const level = LEVELS[idx];
      expect(level).toBeDefined();
      if (!level) return;

      expect(song.id).toBe(level.id);
      expect(song.bpm).toBe(level.bpm);
      expect(song.bpm).toBeGreaterThanOrEqual(135);
      expect(song.mood).toBe(expectedMoods[idx]);

      assertValidSongStructure(song);
    });
  });

  it('includes an extra dark high-velocity hidden track faster than all 6 level tracks', () => {
    expect(HIDDEN_DARK_SONG.id).toBe(HIDDEN_DARK_SONG_ID);
    expect(getSongById(HIDDEN_DARK_SONG_ID)).toBe(HIDDEN_DARK_SONG);
    expect(HIDDEN_DARK_SONG.mood).toBe('dark');

    const maxStandardBpm = Math.max(...SONGS.map((s) => s.bpm));
    expect(HIDDEN_DARK_SONG.bpm).toBeGreaterThan(maxStandardBpm);
    expect(HIDDEN_DARK_SONG.bpm).toBeGreaterThanOrEqual(200);

    assertValidSongStructure(HIDDEN_DARK_SONG);
  });
});
