import { createCanvas } from './canvas.js';
import { legacyReserve, reserveOffer } from './rally.js';
import { profileStorage } from './profile-storage.js';
import { REAR_LAMPS } from './vehicle-lights.js';

export const projectCopy = {
  ja: {
    projectTitle: 'レストア工房',
    projectFitted: 'パネル装着',
    projectEmpty: '次の車を選んでな',
    projectPanel: '街を走り切ってパネルを調達',
    projectRace: 'ライバルに勝つとリカが買い取りに来るで',
    projectBonus: 'ハートでブースト＋',
    projectBay: '初売却で作業場が2台分に',
    projectPair: 'もう1台も走行中に整備',
    projectBuy: '仕入れる',
    projectDrive: '優先して整備',
    projectSell: 'リカに売る',
    projectOffer: 'リカの買取額',
    projectWin: '次の勝利で査定＋2 cr',
    projectInvest: '全額で設計図を作る',
    projectPlan: '設計図で次からパネル装着済み',
  },
  en: {
    projectTitle: 'Restoration shop',
    projectFitted: 'Panels fitted',
    projectEmpty: 'Choose a project',
    projectPanel: 'Finish a city to fit panels',
    projectRace: 'Beat a rival for Rika’s offer',
    projectBonus: 'Boost per heart +',
    projectBay: 'First sale opens a second bay',
    projectPair: 'Both bays fit panels as you drive',
    projectBuy: 'Source',
    projectDrive: 'Work on first',
    projectSell: 'Sell to Rika',
    projectOffer: 'Rika offers',
    projectWin: 'Win again for +2 cr',
    projectInvest: 'Invest all credits in chassis plans',
    projectPlan: 'Chassis plans skip panel fitting',
  },
  it: {
    projectFitted: 'Pannelli montati',
    projectTitle: 'Officina di restauro',
    projectEmpty: 'Scegli un progetto',
    projectPanel: 'Completa una città per montare i pannelli',
    projectRace: 'Batti una rivale per l’offerta di Rika',
    projectBonus: 'Turbo per cuore +',
    projectBay: 'La prima vendita apre un secondo posto',
    projectPair: 'Monti i pannelli su entrambe le auto guidando',
    projectBuy: 'Compra',
    projectDrive: 'Dai priorità',
    projectSell: 'Vendi a Rika',
    projectOffer: 'Offerta di Rika',
    projectWin: 'Rivinci per altri 2 cr',
    projectInvest: 'Investi tutti i crediti nel progetto del telaio',
    projectPlan: 'Il progetto evita il montaggio dei pannelli',
  },
};

const models = ['Sakura', 'Aoi GT', 'Kogane RS'];
const cost = [0, 4, 10];
const plans = 20;
const bid = (p) => [5, 12, 20][p.model] + 2 * (p.stage - 2);
const bonus = (p) => 4 * (p.model + 1);
const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;

function load(db) {
  try {
    const s = JSON.parse(db.read('shop'));
    if (
      s &&
      integer(s.credits, 999) &&
      integer(s.serial, Number.MAX_SAFE_INTEGER - 1) &&
      typeof s.paired === 'boolean' &&
      typeof s.plans === 'boolean' &&
      Array.isArray(s.bays) &&
      s.bays.length <= (s.paired ? 2 : 1) &&
      s.bays.every(
        (p) =>
          integer(p.id, s.serial) && integer(p.model, 2) && integer(p.stage, 5),
      ) &&
      new Set(s.bays.map((p) => p.id)).size === s.bays.length
    )
      return s;
  } catch {}
  return {
    credits: 0,
    serial: 0,
    paired: false,
    plans: false,
    bays: [{ id: 0, model: 0, stage: 0 }],
  };
}

function progress(t, p) {
  if (!p) return t('projectEmpty');
  if (p.stage < 2) return t(p.stage ? 'projectRace' : 'projectPanel');
  return t('projectBonus') + bonus(p);
}

export function createProject(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.project.');
  const save = (s) => db.write('shop', JSON.stringify(s));
  const reserve = (s = load(db)) =>
    reserveOffer(
      s.reserve === undefined ? legacyReserve(storage) : s.reserve,
      s.credits,
    );
  // The payment and the tank share one durable shop record. Re-read the
  // balance and the quoted level inside the lock before charging anything.
  function buyReserve(expectedLevel) {
    const s = load(db);
    const { level, next, spec } = reserve(s);
    if (!next || level !== expectedLevel || s.credits < next.price)
      return false;
    s.credits -= next.price;
    s.reserve = { level: level + 1, tune: level ? spec.tune : 'base' };
    return db.commit('shop', JSON.stringify(s));
  }
  function selectReserve(tune) {
    const s = load(db);
    const { level, tunes } = reserve(s);
    if (!level || !tunes.includes(tune)) return false;
    s.reserve = { level, tune };
    return db.commit('shop', JSON.stringify(s));
  }
  function options(s) {
    const list = [];
    for (const p of s.bays) {
      list.push({
        id: 'drive' + p.id,
        key: 'projectDrive',
        name: models[p.model],
        selected: p === s.bays[0],
        apply() {
          s.bays.reverse();
        },
      });
    }
    const project = s.bays[0];
    if (project?.stage >= 2)
      list.push({
        id: 'sell' + project.id,
        key: 'projectSell',
        name: models[project.model] + ' +' + bid(project) + ' cr',
        apply() {
          s.credits = Math.min(999, s.credits + bid(project));
          s.bays.shift();
          s.paired = true;
        },
      });
    if (s.bays.length < (s.paired ? 2 : 1))
      models.forEach((name, model) => {
        if (s.bays.some((p) => p.model === model)) return;
        list.push({
          id: 'buy' + model,
          key: 'projectBuy',
          name: name + ' · ' + cost[model] + ' cr',
          disabled: s.credits < cost[model],
          apply() {
            s.credits -= cost[model];
            s.bays.unshift({ id: ++s.serial, model, stage: s.plans ? 1 : 0 });
          },
        });
      });
    if (s.paired && !s.plans)
      list.push({
        id: 'plans',
        key: 'projectInvest',
        name: '≥ ' + plans + ' cr',
        disabled: s.credits < plans,
        apply() {
          s.plans = true;
          s.credits = 0;
        },
      });
    return list;
  }
  return {
    reserve: () => reserve(),
    buyReserve,
    selectReserve,
    menu(t) {
      const s = load(db),
        project = s.bays[0];
      const text = [
        s.credits + ' cr',
        progress(t, project),
        t(s.paired ? 'projectPair' : 'projectBay'),
      ];
      if (project?.stage >= 2 && project.stage < 5) text.push(t('projectWin'));
      if (s.paired) text.push((s.plans ? '✓ ' : '') + t('projectPlan'));
      const actions = options(s).map(
        ({ id, key, name, selected, disabled }) => ({
          id,
          label: t(key) + ' · ' + name,
          selected,
          disabled,
        }),
      );
      return {
        title: t('projectTitle'),
        text: text.join(' · '),
        actions,
        project,
      };
    },
    act(id) {
      const s = load(db);
      const action = options(s).find((a) => a.id === id);
      if (!action || action.disabled || action.selected) return false;
      action.apply();
      save(s);
      return true;
    },
    begin(run) {
      const { bays } = load(db);
      run.club.shop = { project: bays[0], bays, until: run.elapsed + 4 };
    },
    tick(run, frame) {
      const { project } = run.club.shop;
      if (frame.heart && project?.stage >= 2)
        run.boost = Math.min(100, run.boost + bonus(project));
    },
    finish(run, result) {
      const entry = run.club.shop;
      if (run.trial || entry.done || !entry.project) return;
      entry.done = true;
      const s = load(db);
      // A sale or a bay change during a pause cannot transfer this city's win.
      for (const p of s.bays) {
        if (!entry.bays.some((b) => b.id === p.id && b.stage === p.stage))
          continue;
        if (
          p.stage === 0 ||
          (p.id === entry.project.id && result.win && p.stage < 5)
        )
          p.stage++;
      }
      save(s);
      const p = s.bays.find((b) => b.id === entry.project.id);
      entry.retained = Boolean(p);
      if (!p || p.stage === entry.project.stage) return;
      return p.stage === 1
        ? { key: 'projectFitted', value: models[p.model] }
        : { key: 'projectOffer', value: bid(p) + ' cr' };
    },
    cue(run, t) {
      const { project: p, until } = run.club.shop;
      if (run.elapsed > until) return '';
      if (p?.stage >= 2) return t('projectOffer') + ' · ' + bid(p) + ' cr';
      return progress(t, p);
    },
  };
}

// Fit replacement panels over the donor shell without changing its lamps,
// open cockpit, occupants or wheel positions. Cache by style, not by sale.
const finishes = new WeakMap();
export function projectBody(base, project) {
  if (!project) return base;
  const stage = Math.min(project.stage, 2);
  const key = project.model * 3 + stage;
  if (!finishes.has(base)) finishes.set(base, []);
  const cache = finishes.get(base);
  if (cache[key]) return cache[key];
  const [color, shade] = [
    ['#ff6f9f', '#a4244e'],
    ['#61e7ff', '#217998'],
    ['#ffcf4e', '#bb4f23'],
  ][project.model];
  const ink = '#170f28',
    pearl = '#fff9d6';
  function paint(sprite, pose) {
    const car = createCanvas(sprite.width, sprite.height),
      ctx = car.getContext('2d');
    ctx.drawImage(sprite, 0, 0);
    const rect = (c, x, y, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    function panel(x, y, w, h) {
      rect(ink, x - 1, y - 1, w + 2, h + 2);
      rect([ink, '#797f9b', color][stage], x, y, w, h);
      if (!stage) {
        for (let i = 0; i < w; i += 4) rect('#81534c', x + i, y + 1, 2, h - 1);
        rect('#d48755', x, y, w);
        rect(color, x + 5, y, w - 10);
        for (let i = 0; i < h; i++) {
          rect('#c4c1ca', x + 1 + Math.floor(i / 2), y + i, 2);
          rect('#70667a', x + w - 3 - Math.floor(i / 2), y + i, 2);
        }
      } else if (stage === 1) {
        for (let i = 0; i < h - 1; i++)
          rect('#a3b1c7', x + Math.floor(w / 2) - i, y + i, 4);
        rect(pearl, x, y, w);
        rect(color, x, y + h - 1, w);
        for (const offset of [1, w - 2]) rect(ink, x + offset, y + 2);
      } else {
        rect(shade, x, y + h - 2, w, 2);
        for (let i = 0; i < h; i++) {
          const center = x + Math.floor((w + h) / 2) - i;
          for (let mark = 0; mark <= project.model; mark++) {
            const dx = center - 2 * project.model + 4 * mark;
            rect(ink, dx, y + i, 2);
            rect(pearl, dx - 1, y + i, 2);
          }
        }
        rect(pearl, x, y, Math.floor(w / 4));
      }
    }
    const trim = stage === 1 ? '#bfc7da' : color;
    if (pose >= 3) {
      const parked = pose === 3,
        dy = parked ? 18 : 0;
      if (parked) panel(3, 28, 12, 4);
      else panel(21, 11, 30, 8);
      if (stage === 2) {
        rect(ink, 2, 3 + dy, 15, 2);
        rect(trim, 1, 3 + dy, 15);
        rect(trim, 6, 5 + dy, 2, 2);
        rect(trim, 68, 19 + dy, 6);
        for (const cx of [13, parked ? 59 : 60]) {
          rect(ink, cx - 3, 15 + dy, 7, 5);
          rect(trim, cx - 2, 14 + dy, 5, 7);
          rect(ink, cx - 1, 15 + dy, 3, 5);
          rect(ink, cx - 2, 16 + dy, 5, 3);
          rect(pearl, cx, 17 + dy);
          rect(pearl, cx - 2, 14 + dy, 3);
        }
      }
    } else {
      const [left, right] = REAR_LAMPS[pose];
      const center = Math.floor((left.x + left.w + right.x) / 2);
      panel(center - 8, left.y - 1, 16, 5);
      const edge = left.y + left.h + 1;
      for (const lamp of [left, right]) {
        rect(stage === 0 ? '#84413b' : shade, lamp.x, edge, lamp.w, 2);
        rect(trim, lamp.x + 1, edge, lamp.w - 2);
      }
      if (stage === 2) {
        rect(ink, center - 18, left.y - 5, 36, 3);
        rect(color, center - 17, left.y - 5, 34);
        for (const x of [center - 18, center + 14]) {
          rect(shade, x, left.y - 5, 4, 3);
          rect(pearl, x, left.y - 5, 4);
        }
      }
    }
    return car;
  }
  return (cache[key] = {
    cars: base.cars.map(paint),
    sideCar: paint(base.sideCar, 4),
  });
}
