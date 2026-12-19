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
  const order = document.getElementById('club-order');
  const progress = document.getElementById('club-progress');
  const upgrades = document.getElementById('club-upgrades');
  const preview = document.getElementById('club-project-art');

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const { source, action } = button.dataset;
    club.act(source, action);
    changed();
    const next = [...root.querySelectorAll('button')].find(
      (b) =>
        b.dataset.source === source &&
        b.dataset.action === action &&
        !b.disabled,
    );
    (next || root.querySelector('summary')).focus({ preventScroll: true });
  });

  return (run, renderer, build, livery) => {
    root.hidden = run.trial;
    if (root.hidden) return;
    const series = club.menu(t, 'series');
    order.setAttribute('aria-label', series.title);
    order.replaceChildren(...series.order.map((id, i) => position(id, i, t)));
    progress.replaceChildren();
    upgrades.replaceChildren();
    const project = club.menu(t, 'project');
    preview.hidden = !project.project;
    if (renderer && project.project)
      renderer.drawGarageCar(
        preview,
        build.id,
        build.generation,
        livery,
        project.project,
      );

    // Standings and earned upgrades are a single list. Nothing here changes
    // which encounters the next city can offer.
    for (const source of ['series', 'show', 'meet', 'pit', 'team', 'project']) {
      const item =
        source === 'series'
          ? series
          : source === 'project'
            ? project
            : club.menu(t, source);
      const actions = item.actions.filter((action) => {
        if (source === 'pit' && ['pitBay', 'pitGap'].includes(action.id))
          return false;
        if (source === 'team' && ['race', 'service'].includes(action.id))
          return false;
        if (source === 'project' && action.selected) return false;
        return !action.disabled;
      });
      if (!actions.length && ['pit', 'team'].includes(source)) continue;
      const row = document.createElement('div');
      const label = document.createElement('p');
      label.textContent =
        !actions.length && item.summary ? item.summary : item.text;
      row.append(label);
      if (actions.length) {
        const buttons = document.createElement('div');
        buttons.className = 'tour-actions';
        for (const action of actions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.source = source;
          button.dataset.action = action.id;
          button.textContent = action.label;
          if (action.selected != null)
            button.setAttribute('aria-pressed', String(action.selected));
          buttons.append(button);
        }
        row.append(buttons);
      }
      (source === 'project' ? upgrades : progress).append(row);
    }
  };
}
