import { CHAIN_GOAL } from './chain.js';
import { eventLabel, forkEvents } from './chain-events.js';
import { LIVERY_WINS } from './tour.js';

function chainCue(run, fork, t) {
  const { chain, duel, elapsed } = run;
  const activity = run.club?.activity.cue?.(run, t);
  if (fork?.alternate && !run.routeChoices[fork.id])
    return (run.club?.id === 'series' && activity) || forkEvents(fork, t);
  if (activity && ['pit', 'show'].includes(run.club.id)) return activity;
  if (elapsed - chain.cometAt < 5) return t('cometUnlocked');
  if (duel?.paintWins && elapsed - duel.ended < 3.5) {
    const progress =
      duel.paintWins === LIVERY_WINS
        ? t('paintWon')
        : duel.paintWins === LIVERY_WINS - 1
          ? t('gapLearned')
          : t('lineLearned');
    return duel.rival.name + ' · ' + progress;
  }
  if (run.japan?.goal && elapsed - run.japan.legAt < 2) return run.japan.label;
  if (activity) return activity;
  if (chain.active) return t(chain.lastLinked ? 'linkedBurst' : 'freeBurst');
  if (chain.burst > 0 || chain.points === CHAIN_GOAL) return t('burstReady');
  if (elapsed - chain.lastAt < 1.25 && chain.last !== 'burst') {
    const label = t('chain_' + chain.last);
    return chain.last === 'break' ? label : label + ' +' + chain.gain;
  }
  if (elapsed - chain.awardedAt < 4.5) {
    if (chain.earnedRegion && (!chain.trained || elapsed - chain.awardedAt < 3))
      return t(chain.earnedRegion) + ' · ' + t('regionWon');
    if (chain.trained) return t(chain.trained) + ' +1';
  }
  if (chain.event) return t('cityBonus') + ' ' + eventLabel(chain.event, t);
  return t('chainHint');
}

export function chainDisplay(panel, t) {
  const pips = panel.querySelector('[role="progressbar"]');
  const label = panel.querySelector('#chain-cue');
  let previous;
  return function update(run, fork, driving) {
    panel.hidden = run.trial || run.status === 'finished';
    if (panel.hidden) return;
    // Keep the dashboard height stable during crossings and recoveries.
    panel.classList.toggle('at-sea', !driving);
    if (!driving) return;
    const { chain } = run;
    const shown = chain.active ? CHAIN_GOAL : chain.points;
    if (shown !== previous) {
      pips.setAttribute('aria-valuenow', shown);
      [...pips.children].forEach((pip, i) =>
        pip.classList.toggle('earned', i < shown),
      );
      previous = shown;
    }
    panel.classList.toggle('firing', chain.active);
    const cue = chainCue(run, fork, t);
    if (label.textContent !== cue) label.textContent = cue;
  };
}
