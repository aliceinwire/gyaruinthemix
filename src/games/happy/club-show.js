import { chargeChain, CHAIN_GOAL } from './chain.js';
import { exitTime } from './drive-network.js';
import { profileStorage } from './profile-storage.js';
import { chargeTank } from './rally.js';
import { applyRebuildBonus } from './rebuild.js';
import { NAV, PLAYER_Z } from './route.js';
import { TRAFFIC, passingLaneClear } from './traffic.js';

const flight = 2.9;
const launchSpeed = 535;
const lanes = [-1, 0, 1];
const styles = ['echo', 'split', 'truck'];
const laneName = (lane, t) => t(['left', 'middleLane', 'right'][lane + 1]);

// Check the scheduled car and any displacement from a collision.
function clear(run, lane, time) {
  return !TRAFFIC.some((car) => {
    const body = run.traffic.get(car.id);
    return (
      !body?.hidden &&
      Math.abs(car.lane + (body?.lateral || 0) - lane) < 0.8 &&
      Math.abs(car.passTime + (body?.depth || 0) / car.relative - time) < 0.7
    );
  });
}

function choiceWindow(run, road, time, end) {
  // Short stages can fit an early jump. Leave both lanes free for the
  // final approach, even when a linked ramp or Echo is unlocked.
  const gate = exitTime(run, road);
  if (gate !== undefined && end > gate - 2 && time < gate + 1) return true;
  return (
    !run.japan &&
    NAV.FORKS.some((fork) => time < fork.time + 2.5 && end > fork.time - 6)
  );
}

function ramp(run, road, from, state) {
  const end = Math.min(road.end, 630);
  for (let time = from; time < end - flight - 0.6; time += 0.4) {
    if (choiceWindow(run, road, time, time + flight)) continue;
    const open = lanes.filter((lane) => clear(run, lane, time + flight));
    const lane = [run.rivals.preferred?.lane ?? 1, -1, 1, 0].find(
      (side) =>
        open.includes(side) &&
        clear(run, side, time) &&
        clear(run, side, time - 0.75),
    );
    if (lane == null) continue;
    return { time, lane, pads: landingLanes(state, open, lane) };
  }
}

function landingLanes(state, open, rampLane) {
  if (state.signature === 'switch') return open;
  const distance = (lane) => Math.abs(lane - rampLane);
  return open
    .filter((lane) => distance(lane) <= 1)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, state.landings ? 2 : 1);
}

function launch(run, state, rig) {
  const { duel } = run;
  // With the ramp's fixed speed, estimate where the rival will be at touchdown.
  const gap =
    duel?.ended === null
      ? duel.position -
        run.progress -
        flight * (1 - (duel.rival.pace * 340) / launchSpeed)
      : Infinity;
  const open = lanes.filter(
    (lane) =>
      clear(run, lane, rig.time + flight) &&
      (Math.abs(gap) > 0.3 || Math.abs(lane - duel.lane) >= 0.8),
  );
  rig.pads = landingLanes(state, open, rig.lane);
  rig.recoveries = run.recoveries;
  return rig.pads.length > 0;
}

function echo(run, state, road, source, depth) {
  const time = run.progress + 1.55;
  if (
    time > Math.min(road.end, 630) - 0.25 ||
    choiceWindow(run, road, run.progress, time)
  )
    return;
  const options = lanes.filter(
    (lane) =>
      Math.abs(lane - source) === 1 &&
      !(
        run.duel?.ended === null &&
        Math.abs(run.duel.lane - lane) < 0.8 &&
        run.duel.position - run.progress < 0.5
      ) &&
      clear(run, lane, time) &&
      passingLaneClear(run, lane, 1.55),
  );
  if (!options.length) return;
  const split = (state.style === 'split' || state.split) && !source;
  state.target = {
    time,
    lanes: split ? options : options.slice(0, 1),
    depth,
    split,
  };
}

function collect(run, state, bank) {
  run.hearts++;
  run.combo++;
  run.score += 150 * ++state.hits;
  run.boost = Math.min(100, run.boost + 10);
  applyRebuildBonus(run, 'heartTune');
  chargeTank(run.tank);
  chargeChain(run, 'heart');
  if (bank) run.chain.points = CHAIN_GOAL;
}

function jump(run, { previous, road, input }) {
  const state = run.club.state;
  const rig = state.ramp;
  run.jumpLift = 0;
  run.airborne = false;
  if (!rig || run.progress < rig.time) return;
  if (previous < rig.time) {
    rig.started =
      !input.brake &&
      Math.abs(run.lane - rig.lane) < 0.4 &&
      run.speed >= 230 &&
      !run.collision &&
      clear(run, rig.lane, rig.time) &&
      launch(run, state, rig);
  }
  if (rig.started && run.recoveries === rig.recoveries) {
    const u = (run.progress - rig.time) / flight;
    if (Math.abs(run.lane) > 1.32 || run.collision) rig.foul = true;
    if (u < 1) {
      // A fixed launch velocity makes the landing pad and arc share a clock.
      if (!rig.foul) run.speed = launchSpeed;
      const height = 4 * u * (1 - u);
      run.jumpLift = (run.reducedMotion ? 17 : 48) * height;
      run.airborne = height > 0.48;
      return;
    }
    if (
      !rig.foul &&
      rig.pads.some(
        (lane) =>
          Math.abs(run.lane - lane) < 0.4 && clear(run, lane, run.progress),
      )
    ) {
      state.touchdown = true;
    }
  }
  state.ramp = state.linked
    ? ramp(run, road, run.progress + 1.85, state)
    : null;
  state.linked = false;
}

function tick(run, { heart, road, previous }) {
  const state = run.club.state;
  if (state.touchdown) {
    state.touchdown = false;
    if (!run.collision && run.duel?.impactAt !== run.elapsed) {
      collect(run, state, state.signature === 'boost');
      state.landed = run.elapsed;
    }
  }
  if (state.style === 'truck') return;
  const target = state.target;
  if (target && run.progress >= target.time) {
    state.target = null;
    const lane = Math.round(run.lane);
    if (
      previous <= target.time &&
      target.lanes.includes(lane) &&
      Math.abs(lane - run.lane) < 0.45 &&
      clear(run, lane, target.time) &&
      !run.collision
    ) {
      const bank = target.split && lane < 0;
      collect(run, state, bank);
      if (
        !bank &&
        target.depth < (state.echo ? 4 : 3) &&
        (state.echo || state.style === 'split' || state.split)
      ) {
        echo(run, state, road, lane, target.depth + 1);
      }
    }
  }
  if (heart && !state.target) echo(run, state, road, Math.round(run.lane), 1);
}

export function createShow(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.show.');
  const count = (key) =>
    Math.min(3, Math.max(0, Math.floor(Number(db.read(key)) || 0)));
  const flag = (key) => db.read(key) === '1';
  function setup() {
    const parts = count('parts'),
      landings = count('landings');
    const echo = flag('echo'),
      split = flag('split');
    const unlocked = parts > 0 || echo || split;
    const choice = db.read('style');
    const style =
      styles.includes(choice) && (choice !== 'split' || unlocked)
        ? choice
        : 'echo';
    const trick = db.read('signature');
    const signature = ['boost', 'switch'].includes(trick) ? trick : null;
    return { style, echo, split, unlocked, parts, landings, signature };
  }
  return {
    menu(t) {
      const state = setup();
      const { style, parts, landings, signature } = state;
      const actions = styles.map((id) => ({
        id,
        label: t('show_' + id),
        selected: id === style,
        disabled: id === 'split' && !state.unlocked,
      }));
      const truck = style === 'truck';
      const guide = state.split && !truck ? 'split' : style;
      const info = [t('show_' + guide + 'Guide')];
      if (truck) {
        info.push(
          t('showRig' + Math.min(2, landings)) + ' · ' + landings + '/3',
        );
        info.push(signature ? t('show_' + signature) : t('showRetire'));
        if (landings === 3 && !signature)
          for (const id of ['boost', 'switch'])
            actions.push({ id, label: t('show_' + id) });
      } else {
        if (!(state.echo && state.split))
          info.push(t('showParts') + ' ' + parts + '/3');
        if (parts === 3 && !state[style])
          actions.push({
            id: 'print',
            label: t('showPrint') + ' · ' + t('show_' + style),
          });
        if (state.echo) info.push(t('showEchoKept'));
        if (state.split) info.push(t('showSplitKept'));
      }
      return { title: t('showTitle'), text: info.join(' · '), actions };
    },
    act(id) {
      const state = setup();
      if (styles.includes(id) && (id !== 'split' || state.unlocked))
        db.write('style', id);
      else if (
        id === 'print' &&
        state.style !== 'truck' &&
        state.parts === 3 &&
        !state[state.style]
      ) {
        db.write(state.style, '1');
        db.write('parts', '0');
      } else if (
        ['switch', 'boost'].includes(id) &&
        state.style === 'truck' &&
        state.landings === 3 &&
        !state.signature
      ) {
        db.write('signature', id);
        db.write('landings', '0');
      }
    },
    begin(run) {
      const state = setup();
      run.club.state = { ...state, hits: 0, linked: state.landings >= 2 };
    },
    beforeTraffic(run, frame) {
      const state = run.club.state;
      if (state.style !== 'truck') return;
      if (!state.planned) {
        state.ramp = ramp(run, frame.road, frame.previous + 3.6, state);
        state.planned = true;
      }
      jump(run, frame);
    },
    tick,
    finish(run) {
      const state = run.club.state;
      const key = state.style === 'truck' ? 'landings' : 'parts';
      if (!state.hits || state.finished) return;
      state.finished = true;
      const before = count(key);
      const after = Math.min(3, before + state.hits);
      db.write(key, String(after));
      if (before === after) return;
      if (key === 'parts' && !state.unlocked)
        return { key: 'show_split', value: '✓' };
      return {
        key: key === 'landings' ? 'show_truck' : 'showParts',
        value: after + '/3',
      };
    },
    cue(run, t) {
      const { ramp, target, landed } = run.club.state;
      if (ramp?.started)
        return (
          t('showLand') +
          ' · ' +
          ramp.pads.map((l) => laneName(l, t)).join(' / ')
        );
      if (run.elapsed - landed < 1) return t('showLanded');
      if (ramp && ramp.time - run.progress <= 3)
        return t('showRamp') + ' · ' + laneName(ramp.lane, t);
      if (!target) return '';
      if (target.split && target.lanes.length === 2) return t('showBoth');
      const lane = target.lanes[0];
      return (
        t(target.split && lane < 0 ? 'showBank' : 'show_echo') +
        ' · ' +
        laneName(lane, t)
      );
    },
  };
}

// The deck, takeoff arrows and collection line use the same road clock.
function drawRamp(ctx, x, y, scale, side) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (side || 1), scale);
  const box = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const ink = '#20182f',
    gold = '#ffdc65',
    pink = '#ff64aa';
  // Park the truck on the shoulder. The marked lane stays open.
  const offset = side === 0 ? 145 : 59;
  ctx.translate(offset, 0);
  box(ink, -24, -40, 48, 39);
  box(ink, -21, -7, 9, 8);
  box(ink, 12, -7, 9, 8);
  box(pink, -21, -37, 42, 22);
  box(ink, -18, -34, 36, 16);
  box('#7ddef1', -16, -32, 32, 8);
  box('#ffe8fb', -15, -32, 8, 3);
  box(gold, -22, -12, 8, 4);
  box(gold, 14, -12, 8, 4);
  box('#ac7ba7', -11, -10, 22, 5);
  box(gold, -16, -44, 6, 4);
  box(gold, 10, -44, 6, 4);
  ctx.translate(-offset, 0);
  box(ink, -30, -22, 60, 22);
  box('#6a2859', -27, -19, 54, 17);
  for (const d of [-1, 1]) {
    box(gold, d * 25 - 2, -20, 4, 19);
    for (let i = 0; i < 5; i++) {
      box('#fff7db', d * i * 3 - 2, -18 + i, 4, 3);
      box(pink, d * i * 3 - 2, -10 + i, 4, 4);
    }
  }
  ctx.restore();
}

function drawHeart(ctx, x, y, size, color) {
  for (const [i, width] of [5, 7, 7, 5, 3, 1].entries()) {
    ctx.fillStyle = '#23192e';
    ctx.fillRect(
      x - (width * size) / 2 - 1,
      y + i * size - 1,
      width * size + 2,
      size + 2,
    );
  }
  ctx.fillStyle = color;
  for (const [i, width] of [7, 7, 5, 3, 1].entries())
    ctx.fillRect(
      x - (width * size) / 2,
      y + (i + 1) * size,
      width * size,
      size,
    );
  ctx.fillRect(x - 2.5 * size, y, 2 * size, size);
  ctx.fillRect(x + 0.5 * size, y, 2 * size, size);
  ctx.fillStyle = '#fff7db';
  ctx.fillRect(x - 2.5 * size, y + size, size, size);
}

export function drawShow(ctx, run, project) {
  const { ramp, target } = run.club.state;
  if (run.crash || (!ramp && !target)) return;
  const time = target?.time ?? ramp.time + flight;
  const ahead = time - run.progress;
  if (ahead > 0 && ahead < 3.5) {
    const p = project(PLAYER_Z + ahead * 50);
    for (const lane of target?.lanes ?? ramp.pads) {
      if (!clear(run, lane, time)) continue;
      const x = Math.round(p.center + (2 * p.half * lane) / 3),
        size = Math.max(1, Math.round(p.scale * 3));
      const color =
        !target || (target.split && lane < 0) ? '#65f6df' : '#ffdc65';
      drawHeart(ctx, x, Math.round(p.y) - 11 * size, size, color);
      ctx.fillStyle = color;
      ctx.fillRect(x - 5 * size, Math.round(p.y) - size, size * 10, size);
    }
  }
  if (ramp && !ramp.started && ramp.time - run.progress < 3.5) {
    const p = project(PLAYER_Z + (ramp.time - run.progress) * 48);
    drawRamp(
      ctx,
      Math.round(p.center + (2 * p.half * ramp.lane) / 3),
      Math.round(p.y),
      p.scale,
      ramp.lane,
    );
  }
}

export const showCopy = {
  en: {
    showTitle: 'Heart runs & stunts',
    show_echo: 'Echo',
    show_split: 'Splitter',
    show_truck: 'Stunt truck',
    show_echoGuide:
      'Catch a heart, then move one lane for gold. One gold heart unlocks Splitter.',
    show_splitGuide:
      'Follow gold hearts. At a split, take mint for a burst or gold to keep going.',
    show_truckGuide: 'Take the striped ramp and land on a mint heart.',
    showRetire: 'Three landings let you reset the rig for a permanent trick.',
    showParts: 'Hearts for a blueprint',
    showPrint: 'Reset to keep',
    showEchoKept: 'Echo fitted · up to 4 links',
    showSplitKept: 'Splitter fitted',
    showRig0: 'Single ramp',
    showRig1: 'Extra landing lanes',
    showRig2: 'Linked jumps',
    show_boost: 'Burst on landing',
    show_switch: 'Land in any clear lane',
    showRamp: 'Ramp',
    showLand: 'Land',
    showLanded: 'Clean landing!',
    showBoth: 'Left burst · Right link',
    showBank: 'Burst',
  },
  ja: {
    showTitle: 'ハート＆スタント',
    show_echo: 'エコー',
    show_split: 'スプリッター',
    show_truck: 'スタントトラック',
    show_echoGuide:
      'ハートを取ったら隣の車線へ！ 金のハートを1個取るとスプリッター解放やで',
    show_splitGuide:
      '金のハートを追おう！ 分かれたらミントで加速か、金で続行やで',
    show_truckGuide: '矢印のジャンプ台からミントのハートに着地！',
    showRetire: '3回決めたら台を初期化して得意技を残せるで',
    showParts: '設計図までのハート',
    showPrint: '設計図をリセットして残す',
    showEchoKept: 'エコー装着・最大4連',
    showSplitKept: 'スプリッター装着',
    showRig0: 'ジャンプ台',
    showRig1: '着地レーン追加',
    showRig2: '連続ジャンプ',
    show_boost: '着地で加速',
    show_switch: '空いてる車線ならどこでも着地',
    showRamp: 'ジャンプ台',
    showLand: '着地',
    showLanded: '着地キマった！',
    showBoth: '左で加速・右で続行',
    showBank: '加速',
  },
  it: {
    showTitle: 'Cuori e acrobazie',
    show_echo: 'Eco',
    show_split: 'Bivio',
    show_truck: 'Camion acrobatico',
    show_echoGuide:
      'Prendi un cuore e cambia corsia per quello d’oro. Il primo sblocca Bivio.',
    show_splitGuide:
      'Segui i cuori d’oro. Al bivio scegli il verde per il turbo o l’oro per proseguire.',
    show_truckGuide: 'Sali sulla rampa e atterra sul cuore verde.',
    showRetire:
      'Con tre atterraggi puoi azzerare la rampa per una mossa permanente.',
    showParts: 'Cuori per il progetto',
    showPrint: 'Azzera e conserva',
    showEchoKept: 'Eco attivo · fino a 4 cuori',
    showSplitKept: 'Bivio attivo',
    showRig0: 'Rampa singola',
    showRig1: 'Più corsie di arrivo',
    showRig2: 'Salti in serie',
    show_boost: 'Turbo all’atterraggio',
    show_switch: 'Atterra in ogni corsia libera',
    showRamp: 'Rampa',
    showLand: 'Atterra',
    showLanded: 'Atterraggio perfetto!',
    showBoth: 'Sx turbo · Dx catena',
    showBank: 'Turbo',
  },
};
