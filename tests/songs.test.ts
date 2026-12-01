import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/config/levels.ts';
import { midiToFreq, SONGS } from '../src/audio/songs.ts';

describe('Web Audio 8-bit electro songs', () => {
  it('provides 6 high-paced 64-step tracks aligned with the 6 levels', () => {
    expect(SONGS).toHaveLength(6);

    SONGS.forEach((song, idx) => {
      const level = LEVELS[idx];
      expect(level).toBeDefined();
      if (!level) return;

      expect(song.id).toBe(level.id);
      expect(song.bpm).toBe(level.bpm);
      expect(song.bpm).toBeGreaterThanOrEqual(135);
      expect(song.length).toBe(64);

      expect(song.kick).toHaveLength(64);
      expect(song.snare).toHaveLength(64);
      expect(song.hat).toHaveLength(64);
      expect(song.bass).toHaveLength(64);
      expect(song.arp).toHaveLength(64);
      expect(song.lead).toHaveLength(64);

      const kickCount = song.kick.filter((v) => v > 0).length;
      const leadNotes = song.lead.filter((n): n is number => n !== null);
      expect(kickCount).toBeGreaterThanOrEqual(8);
      expect(leadNotes.length).toBeGreaterThanOrEqual(16);
      for (const midi of leadNotes) {
        expect(midiToFreq(midi)).toBeGreaterThan(100);
      }
    });
  });
});
