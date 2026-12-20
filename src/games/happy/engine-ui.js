import {
  ENGINES,
  MAX_ENGINE_LEVEL,
  engineOffer,
  engineSpeeds,
} from './engines.js';

const $ = (id) => document.getElementById(id);
const speeds = (id, level) => {
  const { cruise, boost } = engineSpeeds(id, level);
  return cruise + ' / ' + boost + ' km/h';
};

export function engineControls({ garage, t, locks, changed }) {
  const shop = $('engine-shop');
  const rows = shop.querySelectorAll('[data-engine]');
  let shown,
    locked,
    saving = false;
  shop.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled || locked || saving) return;
    const id = button.closest('[data-engine]').dataset.engine;
    const { build, engines } = shown;
    const car = build.id;
    const fit = () =>
      !locked && garage.active() === car && garage.fitEngine(car, id, engines);
    saving = button.disabled = true;
    let saved = false;
    try {
      saved = locks
        ? await locks.request('gyaruinthemix.happy.engines.' + car, fit)
        : fit();
    } catch {
      // A failed lock must not turn into an unguarded purchase.
    } finally {
      saving = false;
    }
    changed();
    if (!saved && shown.build.id === car) $('engine-error').hidden = false;
  });

  return (state, freeze) => {
    shown = state;
    locked = freeze;
    const { fitted, levels, points } = state.engines;
    $('engine-error').hidden = true;
    $('engine-points').textContent = points + ' pt';
    $('engine-current').textContent =
      ENGINES[fitted].name +
      ' · Lv ' +
      levels[fitted] +
      ' · ' +
      speeds(fitted, levels[fitted]);
    for (const row of rows) {
      const id = row.dataset.engine;
      const model = ENGINES[id];
      const level = levels[id];
      const { action, cost } = engineOffer(state.engines, id);
      row.classList.toggle('installed', id === fitted);
      row.querySelector('.engine-level').textContent =
        level == null ? '' : 'Lv ' + level + '/' + MAX_ENGINE_LEVEL;
      row.querySelector('.engine-speed').textContent = speeds(id, level ?? 0);
      row.querySelector('.engine-gain').textContent =
        level === MAX_ENGINE_LEVEL
          ? ''
          : t('engineGain').replace('{gains}', '+' + model.gains.join(' / +'));
      const button = row.querySelector('button');
      button.classList.toggle('primary', id === fitted);
      button.textContent = t(action) + (cost ? '\n' + cost + ' pt' : '');
      button.setAttribute(
        'aria-label',
        model.name + ' · ' + button.textContent,
      );
      button.disabled =
        locked || saving || cost > points || action === 'maxEngine';
    }
  };
}
