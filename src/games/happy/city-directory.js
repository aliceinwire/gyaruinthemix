import { tourDirections } from './drive-network.js';
import { prefectures } from './road-atlas.js';
import { drawJapanStamp } from './japan-stamps.js';
import { LANDMARKS } from './landmarks.js';

const $ = (name) => document.getElementById('jp-' + name);
const normalize = (s) =>
  s
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s()-]/g, '');
const cities = prefectures.flatMap((pref) =>
  [...pref.existing, ...pref.cities].map((city) => ({
    ...city,
    pref,
    search: normalize(
      city.name + ' ' + city.ja + ' ' + String(city.code).padStart(5, '0'),
    ),
  })),
);
function node(tag, label) {
  const element = document.createElement(tag);
  element.textContent = label;
  return element;
}

export function cityDirectory(rally, t, renderer) {
  const region = $('prefecture'),
    search = $('search-city'),
    guide = $('directions'),
    list = $('city-list');
  let directions, earned, selected, options;
  let current = 'Tokyo';
  const prefectureName = (pref) =>
    document.documentElement.lang === 'ja' ? pref.ja : pref.name;
  function show(city) {
    selected = city;
    guide.replaceChildren();
    if (!city) {
      guide.textContent = t('jpNoCity');
      return;
    }
    const heading = node('strong', city.name + ' · ' + city.ja);
    guide.append(heading);
    const turns = directions.get(city.name);
    guide.append(node('p', t(turns.length ? 'jpCityGuide' : 'jpStraight')));
    for (const { at, from, to, path } of turns) {
      // Akita's outbound exit and its return exit lead to different prefectures.
      const approach = path === 'morioka' ? from + ' → ' : '';
      guide.append(node('div', approach + at + ' ↗ ' + to));
    }
    for (const item of list.children)
      item.firstChild.setAttribute(
        'aria-pressed',
        String(item.value === city.code),
      );
  }
  function refresh() {
    const term = normalize(search.value);
    const matches = cities.filter((c) =>
      term ? c.search.includes(term) : c.pref.name === current,
    );
    if (region.disabled !== !!term) {
      region.disabled = !!term;
      if (term) region.replaceChildren(node('option', t('jpNational')));
      else {
        region.replaceChildren(...options);
        region.value = current;
      }
    }
    list.replaceChildren(
      ...matches.map((city) => {
        const item = document.createElement('li');
        item.value = city.code;
        const button = document.createElement('button');
        button.type = 'button';
        const text = node('span', city.name);
        text.append(node('small', prefectureName(city.pref) + ' · ' + city.ja));
        if (earned.has(city.name)) {
          const art = document.createElement('canvas');
          art.width = 80;
          art.height = 64;
          art.setAttribute('aria-hidden', 'true');
          const index = LANDMARKS.findIndex((s) => s.city === city.name);
          if (index >= 0) renderer().drawStamp(art, index);
          else drawJapanStamp(art, city.name);
          button.append(art);
          button.setAttribute('aria-label', city.name + ' · ' + t('jpDone'));
        }
        button.append(text);
        button.onclick = () => {
          show(city);
          $('dialog').scrollTop = 0;
        };
        item.append(button);
        return item;
      }),
    );
    show(matches.includes(selected) ? selected : matches[0]);
  }
  region.addEventListener('change', () => {
    current = region.value;
    refresh();
  });
  search.addEventListener('input', refresh);
  return () => {
    directions ??= tourDirections();
    earned = new Set(rally.cities);
    const count = (items) =>
      items.filter((c) => earned.has(c.name)).length + ' / ' + items.length;
    $('city-count').textContent = count(cities);
    options = prefectures.map((pref) => {
      const option = node(
        'option',
        prefectureName(pref) +
          ' · ' +
          count([...pref.existing, ...pref.cities]),
      );
      option.value = pref.name;
      return option;
    });
    region.disabled = false;
    region.replaceChildren(...options);
    region.value = current;
    refresh();
  };
}
