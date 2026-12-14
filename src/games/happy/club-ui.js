import { cityNamed } from './itinerary.js';
import { RIVALS } from './rivals.js';

function position(id, i, t) {
  const slot = document.createElement('li');
  slot.dataset.entry = id;
  const rival = RIVALS.find((r) => r.id === id);
  const label =
    rival?.name || (id === 'player' ? 'ありねぇ' : t('clubTraffic'));
  slot.setAttribute('aria-label', 'P' + (i + 1) + ' · ' + label);
  if (rival) {
    const portrait = new Image(24, 24);
    portrait.alt = '';
    portrait.src = '/game/art/' + id + '-portrait.png';
    slot.append(portrait);
  } else {
    const car = document.createElement('i');
    slot.append(car);
  }
  slot.append('P' + (i + 1));
  return slot;
}

export function clubControls(club, t, changed) {
  const root = document.getElementById('club');
  const title = document.getElementById('club-title');
  const order = document.getElementById('club-order');
  const text = document.getElementById('club-text');
  const actions = document.getElementById('club-actions');
  const note = document.getElementById('club-note');
  const preview = document.getElementById('club-project-art');

  let lockedMode;
  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { mode, action } = button.dataset;
    if (mode && lockedMode) return;
    if (mode) club.select(mode);
    else club.act(root.dataset.selected, action, lockedMode);
    changed();
    // Restore keyboard focus when an upgrade replaces its own button.
    if (action) {
      const next = [...actions.children].find(
        (item) => item.dataset.action === action && !item.disabled,
      );
      (next || root.querySelector('[data-mode][aria-pressed="true"]')).focus({
        preventScroll: true,
      });
    }
  });

  return (run, renderer, build, livery) => {
    root.hidden = run.trial;
    if (root.hidden) return;
    lockedMode =
      !run.drive && run.japan && run.status === 'paused' && run.japan.goal
        ? run.japan.activity
        : undefined;
    const mode = lockedMode ?? club.selected();
    root.dataset.selected = mode;
    for (const button of root.querySelectorAll('[data-mode]')) {
      button.disabled = !!lockedMode && button.dataset.mode !== mode;
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    const fixed = lockedMode && ['meet', 'team', 'show', 'tour'].includes(mode);
    const menu = fixed
      ? { title: run.japan.label, text: run.japan.hint }
      : club.menu(t, mode);
    title.hidden = !menu;
    title.textContent = menu?.title || '';
    text.textContent = menu?.text || t('clubTour');
    order.hidden = !menu?.order;
    order.replaceChildren(
      ...(menu?.order || []).map((id, i) => position(id, i, t)),
    );
    preview.hidden = !menu?.project;
    if (renderer && menu?.project)
      renderer.drawGarageCar(
        preview,
        build.id,
        build.generation,
        livery,
        menu.project,
      );
    actions.replaceChildren(
      ...(menu?.actions || []).map((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = item.id;
        button.textContent = item.label;
        button.disabled = Boolean(item.disabled);
        if (item.selected != null)
          button.setAttribute('aria-pressed', String(item.selected));
        return button;
      }),
    );
    const paused = run.status === 'paused';
    note.hidden = !paused && !menu;
    note.textContent = lockedMode
      ? t('jpGoalMode')
      : paused && run.checkpoint < cityNamed('KAGOSHIMA').index
        ? t('clubNext').replace('{mode}', t('club_' + (run.club?.id || 'tour')))
        : t('clubRoads');
  };
}
