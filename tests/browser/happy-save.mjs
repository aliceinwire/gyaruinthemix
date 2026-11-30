import { SCENES } from '../../src/games/happy/itinerary.js';

export function citySave(checkpoint, additions = {}) {
  const elapsed = SCENES[checkpoint].start;
  const score = checkpoint * 1000;
  return {
    version: 2,
    checkpoint,
    score,
    health: 100,
    hearts: 0,
    elapsed,
    ledger: {
      cities: SCENES.slice(0, checkpoint).map((stage, index) => ({
        index,
        time: stage.duration,
        score: 1000,
      })),
      startedAt: elapsed,
      startScore: score,
      earlierTime: 0,
      earlierScore: 0,
    },
    ...additions,
  };
}
