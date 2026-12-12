import { TITLE_WINS } from './rivals.js';
import { CARS, PARTS, THRESHOLDS, finishPoints } from './garage.js';

const $ = (id) => document.getElementById(id);

export function tuningGoal({ target, build, progress }, t) {
  if (!target) return t('fullTune');
  const left = THRESHOLDS[build[target] + 1] - progress[target];
  return t('nextPart').replace('{part}', t(target)).replace('{left}', left);
}

export function garageControls({ garage, rally, t, changed, locks }) {
  let shown,
    locked = false;
  function options(select, values, selected) {
    select.replaceChildren(
      ...values.map((value) => new Option(t(value), value)),
    );
    if (values.includes(selected)) select.value = selected;
  }
  function refresh(renderer, freeze) {
    const car = garage.active();
    const state = garage.state(car);
    shown = state.build;
    locked = freeze;
    for (const id of CARS) {
      const input = document.querySelector(
        '[name="garage-car"][value="' + id + '"]',
      );
      input.checked = id === car;
      input.disabled = locked || !garage.owns(id);
      const art = document.querySelector('[data-car-art="' + id + '"]');
      const tier =
        id === car ? shown.generation : garage.state(id).build.generation;
      const badge = document.querySelector('[data-generation="' + id + '"]');
      badge.hidden = !tier;
      badge.textContent = 'GEN ' + tier;
      if (renderer && art.dataset.painted !== String(tier)) {
        renderer.drawGarageCar(art, id, tier);
        art.dataset.painted = String(tier);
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
    for (const part of PARTS) {
      const button = document.querySelector('[data-target="' + part + '"]');
      button.disabled = locked || shown[part] === THRESHOLDS.length - 1;
      button.querySelectorAll('i').forEach((tick, i) => {
        tick.classList.toggle('earned', i < state.progress[part]);
      });
      button.setAttribute('aria-pressed', String(state.target === part));
      document.querySelector(
        '[data-part-progress="' + part + '"]',
      ).textContent = t('partRank').replace('{rank}', shown[part]);
    }
    $('garage-next').textContent = tuningGoal(state, t);
    $('garage-rate').hidden = !state.target;
    const lineup = garage.rivals();
    for (const img of document.querySelectorAll('[data-challenger]')) {
      img.hidden = !lineup.invited.some((r) => r.id === img.dataset.challenger);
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
      : t('rivalTitle')
          .replace('{wins}', Math.min(state.wins, TITLE_WINS))
          .replace('{goal}', TITLE_WINS);
    const remaining = state.choices;
    $('prestige-guide').textContent = t(
      remaining.length
        ? 'prestigeReady'
        : state.unlocks.length === 2
          ? 'prestigeDone'
          : 'prestigeLocked',
    ).replace('{rate}', rate + 1);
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
    $('rebuild-choices').hidden = locked || !remaining.length;
    const rebuild = $('rebuild-specialty');
    options(rebuild, remaining, rebuild.value);
    $('rebuild-effect').textContent = rebuild.value
      ? t(rebuild.value + 'Effect')
      : '';
  }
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
  $('rebuild-specialty').addEventListener('change', () => {
    $('rebuild-effect').textContent = t(
      $('rebuild-specialty').value + 'Effect',
    );
  });
  $('garage-rebuild').addEventListener('click', async () => {
    if (locked) return;
    const { id, generation } = shown;
    const perk = $('rebuild-specialty').value;
    const rebuild = () => garage.rebuild(id, generation, perk);
    if (locks) {
      try {
        await locks.request('gyaruinthemix.happy.rebuild.' + id, rebuild);
      } catch {
        rebuild();
      }
    } else rebuild();
    changed();
  });
  return refresh;
}
