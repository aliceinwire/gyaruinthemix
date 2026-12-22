import { drawCrown } from './car-evolution.js';
import { engineControls } from './engine-ui.js';
import { LIVERY_WINS, REGION_GOAL } from './tour.js';
import { RIVALS, TITLE_WINS } from './rivals.js';
import { ORIGINAL_RIVALS } from './rival-roster.js';
import { REWARDS, partCap } from './rebuild.js';
import {
  brakeBonus,
  boostDrain,
  boostRecovery,
  linkSeconds,
  tuningPower,
} from './tuning.js';
import {
  CARS,
  CHAIN_PERKS,
  PARTS,
  finishPoints,
  heartReach,
} from './garage.js';

const $ = (id) => document.getElementById(id);
const reach = (level) => Number((100 * heartReach(level)).toFixed(2)) + '%';
const partValue = {
  steering: reach,
  acceleration: (level) => boostDrain(level) + '/s',
  brakes: (level) => '+' + brakeBonus(level) + '%',
  armor: (level) => tuningPower(level) + ' HP',
  recharge: (level) => '+' + boostRecovery(level) + '/s',
  chainWindow: (level) => linkSeconds(level) + ' s',
};

function compareBuild(build, perk) {
  const values = {
    ...Object.fromEntries(
      PARTS.map((part) => [part, ['Lv ' + build[part], 'Lv 0']]),
    ),
    reach: [reach(build.steering), reach(0)],
    partCost: [0, 1].map((n) => partCap(build.generation + n)),
    repeatPoints: [0, 1].map((n) => '+' + finishPoints(build.generation + n)),
    stampPoints: [0, 1].map(
      (n) => '+' + finishPoints(build.generation + n, true),
    ),
  };
  if (Object.hasOwn(REWARDS, perk)) {
    const rank = build.ranks?.[perk] ?? 0;
    values[perk] = [rank, rank + 1].map((n) => '+' + n);
    values.score = [rank, rank + 1].map((n) => '+' + n * REWARDS[perk]);
  }
  for (const row of $('rebuild-preview').tBodies[0].rows) {
    row.hidden = !values[row.dataset.compare];
    if (row.hidden) continue;
    const [now, after] = values[row.dataset.compare];
    row.cells[1].textContent = now;
    row.cells[2].textContent = after;
  }
}

export function tuningGoal({ target, build, progress, thresholds }, t) {
  if (!target) return t('fullTune');
  const left = thresholds[build[target] + 1] - progress[target];
  return t('nextPart').replace('{part}', t(target)).replace('{left}', left);
}

export function garageControls({
  garage,
  tour,
  rally,
  t,
  changed,
  locks,
  depart,
}) {
  const refreshEngines = engineControls({ garage, t, changed, locks });
  let shown,
    locked = false;
  function options(select, values, selected) {
    select.replaceChildren(
      ...values.map((value) => new Option(t(value), value)),
    );
    if (values.includes(selected)) select.value = selected;
  }
  function bonusText(perk, rank) {
    return t(perk + 'Effect')
      .replace('{rank}', rank)
      .replace('{score}', rank * REWARDS[perk]);
  }
  const dialog = $('rebuild-dialog');
  let candidate;
  function showRebuild() {
    const perk = $('rebuild-specialty').value;
    $('rebuild-error').hidden = true;
    if (perk && candidate) compareBuild(candidate, perk);
    $('rebuild-effect').textContent = Object.hasOwn(REWARDS, perk)
      ? bonusText(perk, 1)
      : perk
        ? t(perk + 'Effect') + ' ' + t(CHAIN_PERKS[perk] + 'Burst')
        : '';
  }
  function refresh(renderer, freeze) {
    const record = tour.state();
    const car = garage.active();
    const state = garage.state(car);
    shown = state.build;
    locked = freeze;
    refreshEngines(state, freeze);
    for (const id of CARS) {
      const input = document.querySelector(
        '[name="garage-car"][value="' + id + '"]',
      );
      input.checked = id === car;
      input.disabled = locked || !garage.owns(id);
      const art = document.querySelector('[data-car-art="' + id + '"]');
      const { generation: tier, crown } =
        id === car ? shown : garage.state(id).build;
      const award = document.querySelector('[data-crown="' + id + '"]');
      award.hidden = !crown;
      if (crown)
        drawCrown(award.querySelector('canvas').getContext('2d'), id, 0, 0);
      const badge = document.querySelector('[data-generation="' + id + '"]');
      badge.hidden = !tier;
      badge.textContent = 'GEN ' + tier;
      const paint = tier + '-' + record.livery;
      if (renderer && art.dataset.painted !== paint) {
        renderer.drawGarageCar(art, id, tier, record.livery);
        art.dataset.painted = paint;
      }
    }
    const missing = ['SHIBUYA', 'CHOFU'].filter((exit) => !rally.stamped(exit));
    $('garage-exits').textContent = missing.length
      ? t('exitGoal').replace(
          '{exits}',
          missing.length === 2 ? t('bothExits') : missing[0],
        )
      : t('sprintUnlocked');
    const rate = finishPoints(shown.generation);
    $('garage-rate').textContent = t('workshopGuide').replace('{rate}', rate);
    const hasPointGoal = shown.draftKit || state.unlocks.length < 2;
    const rivalGoal = t('rivalTitle')
      .replace('{wins}', Math.min(state.wins, TITLE_WINS))
      .replace('{goal}', TITLE_WINS);
    const progressLabel =
      hasPointGoal && state.total < state.rebuildCost
        ? 'tuningTotal'
        : 'tuningReady';
    $('tuning-total').textContent =
      !hasPointGoal && !state.choices.length
        ? rivalGoal
        : t(progressLabel)
            .replace('{total}', state.total)
            .replace('{goal}', state.rebuildCost);
    $('chain-guide').textContent = t('chainGuide').replace(
      '{seconds}',
      linkSeconds(shown.chainWindow),
    );
    for (const part of PARTS) {
      const button = document.querySelector('[data-target="' + part + '"]');
      const level = shown[part];
      const done = level === state.thresholds.length - 1;
      button.disabled = locked || done;
      const value = partValue[part];
      button.querySelector('.part-value').textContent = done
        ? value(level)
        : value(level) + ' → ' + value(level + 1);
      button.querySelector('.tune-meter').value = level;
      button.setAttribute('aria-pressed', String(state.target === part));
      document.querySelector(
        '[data-part-progress="' + part + '"]',
      ).textContent =
        t('partRank').replace('{rank}', level) +
        ' · ' +
        state.progress[part] +
        ' pt';
    }
    $('garage-next').textContent = tuningGoal(state, t);
    const parked = garage.trainingBay(car);
    $('training-guide').hidden = !parked;
    if (parked)
      $('training-guide').textContent = t('trainingGuide').replace(
        '{car}',
        t(parked.build.id),
      );
    $('comet-goal').hidden = garage.owns('comet');
    $('comet-goal').textContent = t('cometGoal')
      .replace('{n}', record.regions.length)
      .replaceAll('{goal}', REGION_GOAL);
    $('auto-label').hidden = !shown.generation;
    $('garage-auto').checked = state.auto;
    $('garage-auto').disabled = locked;
    $('garage-rate').hidden = !state.target;
    const lineup = garage.rivals();
    $('rival-invites').textContent = t('rivalUnlock')
      .replace('{count}', lineup.invited.length)
      .replace('{total}', RIVALS.length);
    for (const img of document.querySelectorAll('[data-challenger]')) {
      const id = img.dataset.challenger;
      const badge = img.parentElement;
      const rival = lineup.invited.find((r) => r.id === id);
      badge.hidden = !rival;
      if (!rival) continue;
      const speed = Math.round(rival.pace * 340);
      badge.querySelector('.rival-speed').textContent = t('rivalSpeed').replace(
        '{speed}',
        rival.sprint ? speed + ' → ' + rival.sprint : speed,
      );
      badge.querySelector('[data-wins]').textContent =
        img.alt + ' ' + record.wins[id] + '/' + LIVERY_WINS;
      badge.querySelector('[data-copy$=Line]').hidden = !record.wins[id];
    }
    const paint = $('garage-paint');
    $('paint-label').hidden = !record.liveries.length;
    paint.disabled = locked;
    paint.replaceChildren(
      new Option(t('factoryPaint'), 'stock'),
      ...RIVALS.filter(({ id }) => record.liveries.includes(id)).map(
        ({ id, name }) => new Option(name + ' · ' + t(id + 'Paint'), id),
      ),
    );
    paint.value = record.livery;
    const preview = $('paint-preview');
    const finish = [car, shown.generation, record.livery].join('-');
    if (
      renderer &&
      record.liveries.length &&
      preview.dataset.painted !== finish
    ) {
      renderer.drawPaintPreview(preview, shown, record.livery);
      preview.dataset.painted = finish;
    }
    $('region-goal').textContent = t('regionGoal')
      .replace('{goal}', REGION_GOAL)
      .replace('{count}', record.regions.length);
    $('tour-title').textContent =
      record.ending === 'sunset' ? '' : t(record.ending);
    const missingPasses = ORIGINAL_RIVALS.filter(
      ({ id }) => !record.slingshots.includes(id),
    );
    const goal = $('perfect-goal');
    goal.hidden = !record.liveries.length || record.ending === 'perfectTour';
    goal.textContent =
      t('perfectGoal') +
      ' ' +
      (missingPasses.length
        ? t('perfectPasses').replace(
            '{names}',
            missingPasses.map(({ name }) => name).join(' · '),
          )
        : t('allPasses'));
    for (const item of document.querySelectorAll('[data-region]')) {
      const region = item.dataset.region;
      const earned = record.regions.includes(region);
      item.classList.toggle('earned', earned);
      item.textContent = (earned ? '✓ ' : '') + t(region);
    }
    const opponent = $('garage-opponent');
    opponent.replaceChildren(
      new Option(t('tourOpponent'), 'tour'),
      ...lineup.invited.map((rival) => new Option(rival.name, rival.id)),
    );
    opponent.value = lineup.preferred?.id || 'tour';
    opponent.disabled = locked || lineup.invited.length === 1;
    $('rival-title').textContent = shown.draftKit
      ? t('kitInstalled')
      : rivalGoal;
    const remaining = state.choices;
    const guide = remaining.length
      ? 'prestigeReady'
      : state.unlocks.length === 2
        ? 'prestigeDone'
        : 'prestigeLocked';
    const next = shown.generation + 1;
    $('prestige-guide').textContent = shown.crown
      ? t(remaining.length ? 'repeatReady' : 'repeatGoal').replace(
          '{gen}',
          next,
        )
      : shown.generation === 3
        ? t('crownGoal')
        : t(guide).replace('{rate}', rate + 1);
    const bonuses = $('rebuild-bonuses');
    bonuses.hidden = !shown.ranks;
    for (const row of bonuses.querySelectorAll('[data-bonus]')) {
      const perk = row.dataset.bonus;
      const rank = shown.ranks?.[perk];
      row.hidden = !rank;
      row.textContent = rank ? bonusText(perk, rank) : '';
    }
    $('garage-prestige').classList.toggle(
      'available',
      remaining.length > 0 && !locked,
    );
    $('specialty-label').hidden = !state.unlocks.length;
    const select = $('garage-specialty');
    select.disabled = locked || state.unlocks.length < 2;
    options(select, state.unlocks, shown.specialty);
    $('active-effect').textContent = state.unlocks.length
      ? t(shown.specialty + 'Effect')
      : '';
    $('chain-install').hidden = !state.perks.length;
    const slot = $('garage-chain');
    slot.disabled = locked || state.perks.length < 2;
    slot.replaceChildren(
      ...state.perks.map((id) => new Option(t(id + 'Perk'), id)),
    );
    if (state.chainPerk) slot.value = state.chainPerk;
    $('chain-effect').textContent = state.chainPerk
      ? t(state.chainPerk + 'Burst')
      : '';
    $('garage-restart').hidden = locked || !remaining.length;
  }
  $('garage-auto').addEventListener('change', () => {
    if (!locked) {
      garage.target(
        shown.id,
        $('garage-auto').checked
          ? 'auto'
          : garage.state(shown.id).target || PARTS[0],
      );
      changed();
    }
  });
  $('garage-chain').addEventListener('change', () => {
    if (!locked) {
      garage.equipChain(shown.id, $('garage-chain').value);
      changed();
    }
  });
  $('garage-paint').addEventListener('change', () => {
    if (!locked) {
      tour.equip($('garage-paint').value);
      changed();
    }
  });
  $('garage-opponent').addEventListener('change', () => {
    if (!locked) {
      garage.preferRival($('garage-opponent').value);
      changed();
    }
  });
  for (const input of document.querySelectorAll('[name="garage-car"]')) {
    input.addEventListener('change', () => {
      if (!locked) {
        garage.select(input.value);
        changed();
      }
    });
  }
  for (const button of document.querySelectorAll('[data-target]')) {
    button.addEventListener('click', () => {
      if (!locked) {
        garage.target(shown.id, button.dataset.target);
        changed();
      }
    });
  }
  $('garage-specialty').addEventListener('change', () => {
    if (!locked) {
      garage.specialize(shown.id, $('garage-specialty').value);
      changed();
    }
  });
  $('rebuild-specialty').addEventListener('change', showRebuild);
  const confirm = $('garage-rebuild');
  const choice = $('rebuild-specialty');
  const skip = $('skip-rebuild');
  const cancel = $('cancel-rebuild');
  function restart() {
    const { build, choices } = garage.state();
    if (!choices.length) return depart();
    candidate = build;
    options(choice, choices);
    $('rebuild-summary').textContent = t('restartBuild')
      .replace('{car}', t(build.id))
      .replace('{gen}', build.generation + 1);
    showRebuild();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function leave() {
    dialog.close();
    depart();
  }
  cancel.addEventListener('click', () => dialog.close());
  skip.addEventListener('click', leave);
  dialog.addEventListener('cancel', (event) => {
    if (confirm.disabled) event.preventDefault();
  });
  confirm.addEventListener('click', async () => {
    if (!dialog.open || confirm.disabled || !choice.value) return;
    const { id, generation } = candidate;
    const perk = choice.value;
    const rebuild = () =>
      dialog.open &&
      garage.active() === id &&
      garage.rebuild(id, generation, perk);
    confirm.disabled = choice.disabled = skip.disabled = cancel.disabled = true;
    let saved = false;
    try {
      saved = locks
        ? await locks.request('gyaruinthemix.happy.rebuild.' + id, rebuild)
        : rebuild();
    } catch {
      // Never retry outside a failed cross-tab lock.
    } finally {
      confirm.disabled =
        choice.disabled =
        skip.disabled =
        cancel.disabled =
          false;
    }
    if (saved) return leave();
    if (
      garage.active() !== id ||
      garage.state(id).build.generation !== generation
    ) {
      dialog.close();
      changed();
      return;
    }
    $('rebuild-error').textContent = t('rebuildFailed');
    $('rebuild-error').hidden = false;
  });
  return { refresh, restart };
}
