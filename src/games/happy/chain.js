import { applyRebuildBonus } from './rebuild.js';
import { linkSeconds } from './tuning.js';

export const CHAIN_GOAL = 5;

export function createChain(saved) {
  const points =
    Number.isInteger(saved?.points) &&
    saved.points >= 0 &&
    saved.points <= CHAIN_GOAL
      ? saved.points
      : 0;
  const count =
    Number.isSafeInteger(saved?.count) && saved.count >= 0 && saved.count < 1000
      ? saved.count
      : 0;
  const checkpoint = {
    points,
    count,
    linked: points > 0 && saved?.linked === true,
  };
  return {
    ...checkpoint,
    checkpoint,
    burst: 0,
    active: false,
    gain: 0,
    lastLinked: false,
    movedAt: -Infinity,
    pending: null,
    last: '',
    lastAt: -Infinity,
  };
}

export function breakChain(run) {
  if (run.trial) return;
  const chain = run.chain;
  if (chain.points || chain.burst) {
    chain.last = 'break';
    chain.lastAt = run.elapsed;
  }
  chain.gain = 0;
  chain.active = chain.linked = false;
  chain.points = chain.burst = 0;
  chain.pending = null;
  chain.movedAt = -Infinity;
}

export function chargeChain(run, kind) {
  const { chain, build, elapsed } = run;
  if (run.trial || run.control !== 'car' || Math.abs(run.lane) > 1.32) return;
  if (kind === 'pass') {
    // Overdrive follows a clean pass even if the driver lets go during the free burst.
    if (chain.active && build.chainPerk === 'overdrive')
      chain.burst = Math.min(2.5, chain.burst + 0.4);
    else if (!run.boosting && elapsed - chain.movedAt > 2) return;
  }
  if (chain.points === CHAIN_GOAL) return;
  let gain = kind === 'rival' ? 3 : 1;
  if (kind === 'rival' && build.id === 'comet' && run.rivalVictory?.slingshot)
    gain = CHAIN_GOAL;
  if (kind === 'heart' && chain.event === 'coast') gain++;
  if (kind === 'pass') {
    if (build.id === 'sprint') gain++;
    if (chain.event === 'mountain') gain++;
  }
  chain.last = kind;
  chain.lastAt = elapsed;
  if (kind !== 'rival') {
    // Consume both halves of a link; a single pass can't pay for two hearts.
    if (
      chain.pending &&
      chain.pending.kind !== kind &&
      elapsed - chain.pending.at <= linkSeconds(build.chainWindow)
    ) {
      gain += 2;
      chain.linked = true;
      chain.last = 'link';
      chain.pending = null;
    } else chain.pending = { kind, at: elapsed };
  }
  chain.gain = gain;
  chain.points = Math.min(CHAIN_GOAL, chain.points + gain);
}

// Keep the full reward in hand during a tow, a slingshot or a brake input.
export function advanceChain(run, brake, dt) {
  const { chain, build, duel } = run;
  chain.active = false;
  if (!chain.burst && chain.points < CHAIN_GOAL) return;
  if (
    run.trial ||
    run.control !== 'car' ||
    brake ||
    Math.abs(run.lane) > 1.32 ||
    duel?.burst > 0 ||
    (duel &&
      !duel.closed &&
      ['drafting', 'wait', 'ready', 'passing'].includes(duel.phase))
  )
    return;
  if (chain.burst === 0) {
    chain.burst = 1.25;
    applyRebuildBonus(run, 'burstTune');
    if (chain.linked && build.id === 'roadster') chain.burst += 0.5;
    if (chain.event === 'express') chain.burst += 0.5;
    if (build.chainPerk === 'recovery')
      run.health = Math.min(100, run.health + 5);
    if (build.chainPerk === 'reserve')
      run.boost = Math.min(100, run.boost + 20);
    chain.burstStage = run.checkpoint;
    chain.count++;
    chain.points = 0;
    chain.lastLinked = chain.linked;
    chain.linked = false;
    chain.last = 'burst';
    chain.lastAt = run.elapsed;
  }
  chain.active = true;
  chain.burst = chain.burst > dt + 1e-8 ? chain.burst - dt : 0;
}
