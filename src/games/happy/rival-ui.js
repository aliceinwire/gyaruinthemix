import { rivalLine, rivalPullingAway } from './rivals.js';

export function rivalCue(run, controlMode, t) {
  const { duel } = run;
  const { phase, rival } = duel;
  const miki = rival.id === 'miki';
  if (phase === 'ready') {
    const action = controlMode === 'gestures' ? 'swipe' : 'steer';
    return t(action + '_' + duel.passDirection);
  }
  if (phase === 'drafting' && duel.preview) return t('hold_' + duel.preview);
  if (phase === 'chase') {
    if (rivalPullingAway(run)) {
      const boosting = run.boosting || run.chain.active;
      return t(boosting ? 'rivalClosing' : 'rivalCatch').replace(
        '{name}',
        rival.name,
      );
    }
    if (duel.usingSkill) {
      const skill = rival.name + ' · ' + t(rival.id + 'Skill');
      if (duel.skillLane === undefined) return skill;
      return (
        skill + ' · ' + t(['left', 'middleLane', 'right'][duel.skillLane + 1])
      );
    }
    const line = rivalLine(run);
    if (line) return t(line);
    if (miki && duel.lane > 0.5) return t('miki_chase');
    const lane =
      duel.lane < -0.5 ? 'left' : duel.lane > 0.5 ? 'right' : 'middleLane';
    return t('rival_chase')
      .replace('{name}', rival.name)
      .replace('{lane}', t(lane));
  }
  if (phase === 'won') {
    let cue = t('rival_won').replace('{name}', rival.name);
    if (duel.cityWins)
      cue += ' · ' + t('rivalCityWins').replace('{n}', duel.cityWins);
    if (duel.invitation)
      cue += ' · ' + t('rivalNext').replace('{name}', duel.invitation);
    if (duel.title) cue += ' · ' + t('rivalTitleWon');
    return cue;
  }
  if (phase === 'passing' || phase === 'missed') return t('rival_' + phase);
  return miki ? t('miki_' + phase) : rival.name + ' · ' + t('rival_' + phase);
}
