import { ENGINES, MAX_ENGINE_LEVEL, engineSpeeds } from './engines.js';
import { CATALOG } from './parts.js';
import { offer } from './workshop.js';

const $ = (id) => document.getElementById(id);
function speeds(id, level, gearing) {
  const { cruise, boost } = engineSpeeds(id, level, gearing);
  return cruise + ' / ' + boost + ' km/h';
}

export function engineControls({ garage, t, locks, changed }) {
  const shop = $('engine-shop');
  const slots = shop.querySelectorAll('[data-slot]');
  const options = $('part-options');
  const warning = $('swap-warning');
  let shown,
    locked,
    pending,
    saving = false,
    slot = 'engine';

  const name = (slot, id) =>
    slot === 'engine' ? ENGINES[id].name : t('part_' + id);
  const stats = (values) =>
    Object.entries(values)
      .filter(([, value]) => value)
      .map(
        ([key, value]) =>
          t('stat_' + key) +
          '\u00a0' +
          (value > 0 ? '+' : '') +
          value +
          (key === 'speed' ? ' km/h' : '%'),
      )
      .join(' · ') || t('stockStats');

  function render() {
    pending = null;
    warning.hidden = true;
    options.hidden = false;
    $('engine-error').hidden = true;
    const { fitted, level, points, car } = shown.shop;
    const { key, ...modifiers } = shown.build.parts ?? {};
    const gearing = CATALOG.gearbox[fitted.gearbox].stats;
    $('part-guide').textContent = t('engineGuide').replace('{car}', t(car));
    $('engine-points').textContent = points + ' pt';
    $('engine-current').textContent =
      name('engine', fitted.engine) +
      ' · Lv ' +
      level +
      ' · ' +
      speeds(fitted.engine, level, gearing);
    for (const button of slots) {
      const key = button.dataset.slot;
      button.setAttribute('aria-pressed', String(key === slot));
      button.querySelector('span').textContent = name(key, fitted[key]);
    }
    $('part-stats').textContent = key ? stats(modifiers) : '';
    $('part-stats').hidden = !key;
    $('part-heading').hidden = false;
    $('part-heading').textContent =
      slot === 'engine' || slot === 'gearbox'
        ? t('engineSpeeds')
        : t('slot_' + slot);
    options.replaceChildren();
    for (const [id, item] of Object.entries(CATALOG[slot])) {
      const deal = offer(shown.shop, slot, id);
      if (!deal) continue;
      const installed = fitted[slot] === id;
      const row = $('part-row').content.firstElementChild.cloneNode(true);
      row.dataset.item = id;
      row.classList.toggle('installed', installed);
      row.querySelector('strong').textContent = name(slot, id);
      if (slot === 'engine') {
        row.dataset.engine = id;
        const rank = installed ? level : 0;
        row.querySelector('.engine-level').textContent = installed
          ? 'Lv ' + rank + '/' + MAX_ENGINE_LEVEL
          : '';
        row.querySelector('.engine-speed').textContent = speeds(
          id,
          rank,
          gearing,
        );
        if (rank < MAX_ENGINE_LEVEL) {
          const current = engineSpeeds(id, rank, gearing);
          const next = engineSpeeds(id, rank + 1, gearing);
          const gains =
            '+' +
            (next.cruise - current.cruise) +
            ' / +' +
            (next.boost - current.boost);
          row.querySelector('.engine-gain').textContent = t(
            'engineGain',
          ).replace('{gains}', gains);
        }
      } else if (slot === 'gearbox') {
        row.querySelector('.engine-speed').textContent = speeds(
          fitted.engine,
          level,
          item.stats,
        );
        row.querySelector('.engine-gain').textContent = stats(item.stats);
      } else {
        row.querySelector('.engine-speed').textContent = stats(item.stats);
      }
      const button = row.querySelector('button');
      button.classList.toggle('primary', installed && slot === 'engine');
      button.textContent =
        t(deal.action) + (deal.cost ? '\n' + deal.cost + ' pt' : '');
      button.setAttribute(
        'aria-label',
        name(slot, id) + ' · ' + button.textContent,
      );
      button.disabled =
        locked || saving || deal.cost > points || Boolean(deal.disabled);
      options.append(row);
    }
  }

  shop.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled || locked || saving) return;
    if (button.dataset.slot) {
      slot = button.dataset.slot;
      render();
      return;
    }
    if (button.id === 'cancel-swap') {
      const previous = pending;
      render();
      options.querySelector('[data-item="' + previous + '"] button')?.focus();
      return;
    }
    const confirmed = button.id === 'confirm-swap';
    const id = confirmed ? pending : button.closest('[data-item]').dataset.item;
    const expected = shown.shop;
    const { car, level, fitted } = expected;
    const deal = offer(expected, slot, id);
    if (!deal) return;
    if (deal.reset && !confirmed) {
      pending = id;
      $('swap-message').textContent = t('swapWarning')
        .replace(
          '{next}',
          name(slot, id) + (deal.cost ? ' (' + deal.cost + ' pt)' : ''),
        )
        .replace('{old}', name(slot, fitted.engine) + ' Lv ' + level);
      $('part-heading').hidden = true;
      options.hidden = true;
      warning.hidden = false;
      $('cancel-swap').focus();
      return;
    }
    const selected = slot;
    const fit = () =>
      !locked &&
      garage.active() === car &&
      garage.fitPart(car, selected, id, expected, confirmed);
    saving = button.disabled = true;
    let saved = false;
    try {
      saved = locks
        ? await locks.request('gyaruinthemix.happy.engines.' + car, fit)
        : fit();
    } catch {
      // A failed lock must not turn into an unguarded purchase.
    } finally {
      saving = button.disabled = false;
    }
    changed();
    if (!saved && shown.shop.car === car) {
      $('engine-error').hidden = false;
      $('engine-error').scrollIntoView({ block: 'nearest' });
    } else if (shown.shop.car === car && slot === selected && shop.open) {
      options
        .querySelector('[data-item="' + id + '"] button:not(:disabled)')
        ?.focus({ preventScroll: true });
    }
  });
  return (state, freeze) => {
    shown = state;
    locked = freeze;
    render();
  };
}
