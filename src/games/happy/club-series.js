import { CHAIN_GOAL } from './chain.js';
import { exitTime } from './drive-network.js';
import { CITY_JUNCTIONS, sceneForStage } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { RIVALS } from './rivals.js';

export const seriesCopy = {
  ja: {
    seriesTitle: '遠征シリーズ',
    seriesPass: '接触なしで追い抜き',
    seriesRivals: '勝つ相手',
    seriesPro: '合図で抜こう',
    seriesTitleWon: '初代王者',
    seriesFork: '先頭と同じ分岐でチェイン＋1',
    seriesBank: '確保',
    seriesStart: '出発時のチェイン',
    seriesRisk: '持ち越す',
    seriesLoss: '負けたら持ち越し分はゼロやで',
    seriesLicense: 'ライセンス',
    seriesGuide: '次の勝負に持ち越して連勝したら昇級できるで',
    seriesAdvance: '初代王者の称号を残して追い抜き戦へ · P8',
    seriesWin: '優勝！',
    seriesGarage: 'ガレージ',
    seriesExit: '街を走り切ったら確定やで',
  },
  en: {
    seriesTitle: 'Tour series',
    seriesPass: 'Clean passes',
    seriesRivals: 'Beat',
    seriesPro: 'Slingshot past',
    seriesTitleWon: 'Tour champion',
    seriesFork: 'Follow the leader at forks for +1 chain.',
    seriesBank: 'Bank',
    seriesStart: 'Starting chain',
    seriesRisk: 'Risk',
    seriesLoss: 'Lose the next duel and the stake is gone.',
    seriesLicense: 'License',
    seriesGuide: 'Risk a prize and win again to buy a higher license.',
    seriesAdvance: 'Keep the title and start Slingshot at P8',
    seriesWin: 'Champion!',
    seriesGarage: 'Garage',
    seriesExit: 'Settle at the city exit.',
  },
  it: {
    seriesTitle: 'Campionato itinerante',
    seriesPass: 'Sorpassi puliti',
    seriesRivals: 'Batti',
    seriesPro: 'Supera in scia',
    seriesTitleWon: 'Campionesse',
    seriesFork: 'Al bivio segui la prima per +1 alla catena.',
    seriesBank: 'Incassa',
    seriesStart: 'Catena iniziale',
    seriesRisk: 'Rischia',
    seriesLoss: 'Se perdi il duello, perdi i punti rischiati.',
    seriesLicense: 'Licenza',
    seriesGuide:
      'Rischia il premio e vinci ancora per comprare la licenza superiore.',
    seriesAdvance: 'Conserva il titolo e riparti in scia da P8',
    seriesWin: 'Campionesse!',
    seriesGarage: 'Garage',
    seriesExit: 'Conferma al traguardo.',
  },
};

const classes = ['C', 'B', 'A'];
const thresholds = [30, 90, 180];
const seed = (bank) => thresholds.filter((n) => bank >= n).length;
// Four traffic slots and three challenger slots keep the original P8 grid.
function pending(grid) {
  const slots = 3 - grid.beaten.length;
  const drivers = RIVALS.filter((r) => !grid.beaten.includes(r.id));
  // Show the driver on this road in the next free grid slot.
  const index = drivers.indexOf(grid.rival);
  if (slots > 0 && index >= slots) drivers[0] = grid.rival;
  return drivers.slice(0, slots);
}
const rank = (grid) => 8 - grid.passes - grid.beaten.length;
function lineup(grid) {
  const cars = Array(4).fill('traffic');
  cars.splice(4 - grid.passes, 0, 'player');
  const leaders = pending(grid)
    .map((r) => r.id)
    .reverse();
  return [...leaders, ...cars, ...grid.beaten.slice().reverse()];
}
const prize = ({ license, streak }, extra = 0) => {
  const wins = streak + extra;
  return (10 * (license + 1) * wins * (wins + 1)) / 2;
};
function advance(grid, passes, win) {
  grid.passes = Math.min(4, grid.passes + passes);
  if (
    win &&
    (!grid.pro || win.slingshot) &&
    grid.beaten.length < 3 &&
    !grid.beaten.includes(win.id) &&
    RIVALS.some((r) => r.id === win.id)
  )
    grid.beaten.push(win.id);
}

// Only a committed prize travels into a duel. Unclaimed points are safe by default.
function settle(grid, win) {
  if (!grid.risk) grid.bank += prize(grid);
  grid.streak = win ? (grid.risk ? grid.streak + 1 : 1) : 0;
  grid.risk = false;
}
function canBuy(grid) {
  return grid.streak >= 2 && !grid.risk && grid.license < classes.length - 1;
}
function choose(grid, id) {
  if (!grid.streak || grid.risk) return false;
  if (id === 'bank') {
    grid.bank += prize(grid);
    grid.streak = 0;
  } else if (id === 'risk') grid.risk = true;
  else if (id === 'license' && canBuy(grid)) {
    grid.license++;
    grid.streak = 0;
  } else return false;
  return true;
}

export function createSeries(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.series.');
  let active;

  function read() {
    let saved;
    try {
      saved = JSON.parse(db.read('grid') || '{}');
    } catch {}
    const number = (key, limit) => {
      const n = saved?.[key];
      return Number.isInteger(n) && n >= 0 && n <= limit ? n : 0;
    };
    const streak = number('streak', 1000);
    return {
      bank: number('bank', Number.MAX_SAFE_INTEGER),
      license: number('license', classes.length - 1),
      passes: number('passes', 4),
      pro: saved?.pro === true,
      beaten: Array.isArray(saved?.beaten)
        ? [
            ...new Set(
              saved.beaten
                .slice(0, 3)
                .filter((id) => RIVALS.some((r) => r.id === id)),
            ),
          ]
        : [],
      streak,
      risk: streak > 0 && saved?.risk === true,
    };
  }
  function save(grid) {
    db.write('grid', JSON.stringify(grid));
  }
  function canRisk(grid) {
    return grid.streak > 0 && !grid.risk && (!active?.locked || active.won);
  }
  return {
    reset() {
      active = null;
    },
    menu(t) {
      const grid = read();
      // A win leaves the rest of the road to choose. The payout waits for the checkpoint.
      if (active?.won) {
        settle(grid, true);
        choose(grid, active.next);
      }
      const { license, bank, risk, streak, pro } = grid;
      const order = active?.pro === pro ? active : grid;
      const level = seed(bank);
      const names = pending(order)
        .map((r) => r.name)
        .join(' / ');
      const steps = [
        `P${rank(order)}/8`,
        `${t('seriesPass')} ${order.passes}/4`,
        names ? t(pro ? 'seriesPro' : 'seriesRivals') + ' ' + names : '3/3 ✓',
        pro && t('seriesTitleWon'),
        rank(order) === 1 ? t('seriesWin') : names && t('seriesFork'),
        `${t('seriesLicense')} ${classes[license]} +${10 * (license + 1)} pt`,
        `${t('seriesBank')} ${bank} pt`,
        `${t('seriesStart')} +${level}` +
          (level < thresholds.length
            ? ` (${thresholds[level]} pt → +${level + 1})`
            : ''),
      ];
      const actions = [];
      if (active?.won) steps.push(t('seriesExit'));
      if (streak && !risk)
        actions.push({
          id: 'bank',
          label: t('seriesBank') + ' ' + prize(grid) + ' pt',
        });
      if (risk || canRisk(grid)) {
        const label =
          t('seriesRisk') + ' ' + prize(grid) + ' → ' + prize(grid, 1) + ' pt';
        if (risk) steps.push(label);
        else actions.push({ id: 'risk', label });
        steps.push(t('seriesLoss'));
      }
      if (canRisk(grid) && canBuy(grid)) {
        actions.push({
          id: 'license',
          label: `${prize(grid)} pt → ${t('seriesLicense')} ${classes[license + 1]} (+${10 * (license + 2)} pt)`,
        });
      } else if (license < classes.length - 1 && !risk)
        steps.push(t('seriesGuide'));
      if (!pro && rank(grid) === 1)
        actions.push({ id: 'promote', label: t('seriesAdvance') });
      return {
        title: t('seriesTitle'),
        summary:
          !risk && !pro && !bank && !license
            ? steps.slice(0, 3).join(' · ')
            : undefined,
        text: steps.filter(Boolean).join(' · '),
        actions,
        order: lineup(order),
      };
    },
    act(id) {
      const grid = read();
      if (id === 'promote' && !grid.pro && rank(grid) === 1) {
        grid.pro = true;
        grid.passes = 0;
        grid.beaten = [];
        save(grid);
        return;
      }
      if (active?.won) {
        settle(grid, true);
        if (!active.next && choose(grid, id)) active.next = id;
        return;
      }
      if ((active?.locked && id !== 'bank') || !choose(grid, id)) return;
      save(grid);
      // A garage decision changes the pot, never the live race order.
      if (active)
        Object.assign(active, {
          risk: grid.risk,
          streak: grid.streak,
          license: grid.license,
        });
    },
    begin(run, ctx) {
      const grid = read();
      const city = sceneForStage(run.checkpoint, run.routeChoices);
      const gate = exitTime(run, city);
      const selected = ctx.garage.rivals().preferred;
      const rival =
        selected ??
        run.rivals.preferred ??
        pending(grid).find((r) =>
          run.rivals.invited.some((v) => v.id === r.id),
        ) ??
        run.rivals.invited[0];
      const leader = pending({ ...grid, rival }).at(-1);
      run.rivals = {
        ...run.rivals,
        preferred: rival,
        manual: Boolean(selected),
      };
      run.chain.points = Math.max(run.chain.points, seed(grid.bank));
      active = run.club.series = {
        ...grid,
        rival,
        fork:
          gate !== undefined
            ? { time: gate }
            : !run.japan && CITY_JUNCTIONS.find((j) => j.city === city.name),
        leader,
        side: leader?.lane || (city.index % 2 ? 1 : -1),
      };
    },
    tick(run, { pass, won }) {
      const race = run.club.series;
      const choice = race.fork?.id ? run.routeChoices[race.fork.id] : run.turn;
      if (race.fork && choice) {
        if (race.leader && choice === race.side)
          run.chain.points = Math.min(CHAIN_GOAL, run.chain.points + 1);
        race.fork = null;
      }
      if (pass || won) advance(race, pass ? 1 : 0, won);
      // A pass can change the leader, but never reverse an announced turn.
      if (won && race.fork && run.progress < race.fork.time - 6) {
        race.leader = pending(race).at(-1);
        race.side = race.leader?.lane || race.side;
      }
      if (run.duel?.teammate) return;
      if (run.duel) race.encountered = true;
      // Lock at the pass signal, even if the opening later closes.
      if (
        won ||
        ['ready', 'passing', 'won', 'missed'].includes(run.duel?.phase)
      )
        race.locked = true;
      if (won) race.won = true;
    },
    finish(run, result) {
      const race = run.club.series;
      const grid = read();
      if (race.pro === grid.pro) {
        // A relay may have two different winners on the same stretch.
        for (const id of race.beaten)
          if (grid.beaten.length < 3 && !grid.beaten.includes(id))
            grid.beaten.push(id);
        advance(grid, result.passes ?? 0, result.win);
      }
      if (race.encountered || result.win) {
        settle(grid, result.win);
        if (result.win) choose(grid, race.next);
      }
      save(grid);
      active = null;
      return { key: 'seriesTitle', value: 'P' + rank(grid) + '/8' };
    },
    cue(run, t) {
      const race = run.club.series;
      const place = 'P' + rank(race);
      const { fork, side, rival, risk, leader } = race;
      if (fork && run.progress >= fork.time - 6) {
        if (!leader) return '';
        const direction = side === 1 ? 'right' : 'left';
        const destination = fork.id
          ? fork[direction][1]
          : run.exitSign?.[direction];
        if (!destination) return '';
        const arrow = side === 1 ? '→' : fork.id ? '←' : '↑';
        return `${place} ${leader.name} ${arrow} ${destination} +1`;
      }
      if (!run.checkpoint)
        return place + '/8 · ' + t('seriesPass') + ' ' + race.passes + '/4';
      const value = risk ? prize(race, 1) : 10 * (race.license + 1);
      if (race.won)
        return (
          place +
          ' · +' +
          value +
          ' pt' +
          (race.next ? '' : ' · ' + t('seriesGarage'))
        );
      if (run.duel?.phase === 'missed')
        return risk ? place + ' · −' + prize(race) + ' pt' : place + '/8';
      if (canRisk(race))
        return place + ' · ' + t('seriesGarage') + ' ' + prize(race) + ' pt';
      return place + '/8 · ' + (run.duel?.rival || rival).name + ' +' + value;
    },
  };
}
