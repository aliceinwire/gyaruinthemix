import { TITLE_WINS } from './rivals.js';
import { CARS, PARTS, THRESHOLDS } from './garage.js';

const $ = (id) => document.getElementById(id);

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
      if (renderer && !art.dataset.painted) {
        renderer.drawGarageCar(art, id);
        art.dataset.painted = 'true';
      }
    }
    const missing = ['SHIBUYA', 'CHOFU'].filter((exit) => !rally.stamped(exit));
    $('garage-exits').textContent = missing.length
      ? t('exitGoal').replace(
          '{exits}',
          missing.length === 2 ? t('bothExits') : missing[0],
        )
      : t('sprintUnlocked');
    for (const part of PARTS) {
      const button = document.querySelector('[data-target="' + part + '"]');
      button.disabled = locked || shown[part] === 3;
      button.setAttribute('aria-pressed', String(state.target === part));
      document.querySelector(
        '[data-part-progress="' + part + '"]',
      ).textContent = t('partRank').replace('{rank}', shown[part]);
    }
    const target = state.target;
    $('garage-next').textContent = target
      ? t('nextPart')
          .replace('{part}', t(target))
          .replace(
            '{left}',
            THRESHOLDS[shown[target] + 1] - state.progress[target],
          )
      : t('fullTune');
    const lineup = garage.rivals();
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
