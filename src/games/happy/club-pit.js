import { DRIVE_CITIES, sceneForStage } from './itinerary.js';
import { exitTime } from './drive-network.js';
import { profileStorage } from './profile-storage.js';
import { NAV, PLAYER_Z } from './route.js';
import { passingLaneClear, TRAFFIC } from './traffic.js';

export const pitCopy = {
  ja: {
    pitTitle: 'ピットクルー',
    pitGuide:
      '＋の車線でブレーキをかけると修理とブースト補給。別の街で整備するとクルーが育つで',
    pitTraining: '育成',
    pitSolo: '1人で整備',
    pitPair: '2人で同時整備',
    pitPro: '2人で同時整備・回復量アップ',
    pitChief: 'チーフに昇格',
    pitChiefTitle: 'チーフ',
    pitReset: '育成をやり直しても2人で整備',
    pitBay: 'ピット予告',
    pitGap: '追い抜き予告',
    pitBook: 'メモをまとめて予告をずっと使う',
    pitApproachLeft: '左にピットあるで',
    pitApproachRight: '右にピットあるで',
    pitLeft: '左でブレーキ · ピット',
    pitRight: '右でブレーキ · ピット',
    pitWheel: 'タイヤ交換中',
    pitBody: 'ボディ修理中',
    pitDone: '整備完了！',
  },
  en: {
    pitTitle: 'Pit crew',
    pitGuide:
      'Brake in the + lane for repairs and boost. Service in new cities trains the crew.',
    pitTraining: 'Crew training',
    pitSolo: 'One mechanic',
    pitPair: 'Paired service',
    pitPro: 'Paired service · extra repairs',
    pitChief: 'Promote crew chief',
    pitChiefTitle: 'Crew chief',
    pitReset: 'Restart training with paired service forever',
    pitBay: 'Early pit call',
    pitGap: 'Early gap call',
    pitBook: 'Publish roadbook to keep this call',
    pitApproachLeft: 'Pit ahead · Left lane',
    pitApproachRight: 'Pit ahead · Right lane',
    pitLeft: 'Pit · Brake in left lane',
    pitRight: 'Pit · Brake in right lane',
    pitWheel: 'Changing tires',
    pitBody: 'Repairing body',
    pitDone: 'Ready to go!',
  },
  it: {
    pitTitle: 'Squadra ai box',
    pitGuide:
      'Frena nella corsia + per riparazioni e turbo. Le soste in nuove città allenano la squadra.',
    pitTraining: 'Allenamento',
    pitSolo: 'Un meccanico',
    pitPair: 'Lavoro in coppia',
    pitPro: 'In coppia · più riparazioni',
    pitChief: 'Promuovi il caposquadra',
    pitChiefTitle: 'Caposquadra',
    pitReset: 'Riparti da zero mantenendo il lavoro in coppia',
    pitBay: 'Avviso box',
    pitGap: 'Avviso varco',
    pitBook: 'Pubblica il roadbook per conservare l’avviso',
    pitApproachLeft: 'Box a sinistra',
    pitApproachRight: 'Box a destra',
    pitLeft: 'Box · Frena a sinistra',
    pitRight: 'Box · Frena a destra',
    pitWheel: 'Cambio gomme',
    pitBody: 'Riparazione carrozzeria',
    pitDone: 'Si riparte!',
  },
};

// Keep the service lane clear of route decisions and scheduled traffic.
// A displaced vehicle can still close it during the approach.
function serviceBay(road, run) {
  const fork = !road.region && NAV.FORKS.find((f) => f.city === road.name);
  const start = Math.max(
    fork ? fork.time + 3.75 : 0,
    road.start + (run.club.show ? 8 : 4),
  );
  const gate = exitTime(run, road);
  for (let time = start; time < road.end - 1.5; time += 0.5) {
    if (gate !== undefined && time > gate - 3) break;
    for (const lane of [-1, 1]) {
      if (
        !TRAFFIC.some(
          (o) => o.lane === lane && Math.abs(o.passTime - time) < 1.8,
        )
      )
        return { time, lane };
    }
  }
  return null;
}

function open(run, bay) {
  const remaining = bay.time - run.progress;
  return (
    remaining <= bay.lead &&
    remaining >= -entryWindow &&
    !run.collision &&
    !run.crash &&
    !run.duel?.burst &&
    passingLaneClear(run, bay.lane, remaining + 1)
  );
}

const watches = ['pitBay', 'pitGap'];
const workTime = 0.9;
const entryWindow = 0.65;

export function createPit(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.pit.');
  function state() {
    const count = (key) =>
      DRIVE_CITIES.filter((c) => db.read(key + '.' + c.name) === '1').length;
    const stops = count('stop');
    const promoted = Number(db.read('chief'));
    const chief =
      Number.isInteger(promoted) && promoted >= 2 && promoted <= stops;
    const training = Math.min(2, stops - (chief ? promoted : 0));
    const watch = db.read('watch') === 'pitGap' ? 'pitGap' : 'pitBay';
    const published = (key) => db.read('book.' + key) === '1';
    const notes = (key) => (published(key) ? 2 : Math.min(2, count(key)));
    return { stops, chief, training, watch, published, notes };
  }
  return {
    menu(t) {
      const { chief, training, watch, published, notes } = state();
      const grade =
        training === 2 ? 'pitPro' : training || chief ? 'pitPair' : 'pitSolo';
      const text = [
        t('pitGuide') + ' ' + t('pitTraining') + ' ' + training + '/2',
        t(grade) + (chief ? ' · ' + t('pitChiefTitle') + ' ✓' : ''),
        t(watch) + ' ' + notes(watch) + '/2',
      ];
      const actions = watches.map((id) => ({
        id,
        label: t(id) + (published(id) ? ' ✓' : ' ' + notes(id) + '/2'),
        selected: id === watch,
        disabled: published(id),
      }));
      if (!published(watch) && notes(watch) === 2)
        actions.push({ id: 'publish', label: t('pitBook') });
      if (!chief && training === 2) {
        text.push(t('pitReset'));
        actions.push({ id: 'chief', label: t('pitChief') });
      }
      return { title: t('pitTitle'), text: text.join(' · '), actions };
    },
    act(id) {
      const { chief, stops, watch, notes, published } = state();
      if (id === 'chief' && !chief && stops >= 2)
        db.write('chief', String(stops));
      else if (id === 'publish' && !published(watch) && notes(watch) === 2) {
        db.write('book.' + watch, '1');
        db.write(
          'watch',
          watches.find((key) => key !== watch),
        );
      } else if (watches.includes(id) && !published(id)) db.write('watch', id);
      else return false;
      return true;
    },
    begin(run) {
      const { chief, training, watch, published, notes } = state();
      const road = sceneForStage(run.checkpoint, run.routeChoices);
      const rank = (key) => (published(key) || key === watch ? notes(key) : 0);
      run.club.pit = {
        ...serviceBay(road, run),
        city: road.name,
        watch,
        lead: 1.8 + rank('pitBay') * 0.75,
        gap: rank('pitGap'),
        paired: chief || training > 0,
        pro: training === 2,
      };
    },
    beforeTraffic(run, { input, dt }) {
      const bay = run.club.pit;
      if (bay.done || bay.time == null) return;
      if (bay.started == null) {
        if (
          !input.brake ||
          Math.abs(bay.lane - run.lane) > 0.32 ||
          bay.time - run.progress > entryWindow ||
          !open(run, bay)
        )
          return;
        bay.started = run.elapsed;
        run.club.servicing = true;
        run.controlEpoch++;
      }
      // Keep the race clock running so shorter stops reduce the gap to the leader.
      run.speed =
        run.elapsed - bay.started < 0.2 ? run.speed * Math.exp(-20 * dt) : 0;
      run.velocity = 0;
      run.boosting = false;
      run.lane += (bay.lane - run.lane) * (1 - Math.exp(-12 * dt));
      if (run.elapsed - bay.started < workTime * (bay.paired ? 1 : 2)) return;
      bay.done = run.elapsed;
      run.club.servicing = false;
      run.health = Math.min(100, run.health + (bay.pro ? 48 : 30));
      run.boost = Math.min(100, run.boost + (bay.pro ? 55 : 35));
      run.speed = 310;
    },
    beforeRival(run) {
      const bay = run.club.pit;
      if (run.duel && bay.gap)
        run.duel.notes = Math.max(run.duel.notes, bay.gap);
    },
    tick(run) {
      const bay = run.club.pit;
      if (
        bay.watch === 'pitGap'
          ? run.duel
          : bay.started != null || (bay.time <= run.progress && open(run, bay))
      )
        bay.observed = true;
    },
    finish(run, result) {
      const bay = run.club.pit;
      if (bay.city !== result.name) return;
      if (bay.done) db.write('stop.' + bay.city, '1');
      if (bay.observed) db.write(bay.watch + '.' + bay.city, '1');
      const crew = state();
      if (bay.done) return { key: 'pitTraining', value: crew.training + '/2' };
      if (bay.observed && !crew.published(bay.watch))
        return { key: bay.watch, value: crew.notes(bay.watch) + '/2' };
    },
    cue(run, t) {
      const bay = run.club.pit;
      if (bay.done) return run.elapsed - bay.done < 1.2 ? t('pitDone') : '';
      if (bay.started != null)
        return t(
          bay.paired
            ? 'pitPair'
            : run.elapsed - bay.started < workTime
              ? 'pitWheel'
              : 'pitBody',
        );
      if (!open(run, bay)) return '';
      const call =
        bay.time - run.progress > entryWindow ? 'pitApproach' : 'pit';
      return t(call + (bay.lane < 0 ? 'Left' : 'Right'));
    },
  };
}

export function drawPit(ctx, run, project) {
  const bay = run.club.pit;
  if (bay.done || bay.started != null || !open(run, bay)) return;
  const z = PLAYER_Z + Math.max(0, bay.time - run.progress) * 42;
  ctx.save();
  for (let i = 4; i >= 0; i--) {
    const p = project(z + 6 + i * 9);
    const x = Math.round(p.center + (p.half * bay.lane * 2) / 3);
    const y = Math.round(p.y);
    const radius = Math.max(2, Math.round(p.half * 0.24));
    ctx.fillStyle = i % 2 ? '#172348' : '#67ffe5';
    ctx.fillRect(
      x - radius,
      y,
      2 * radius,
      Math.max(1, Math.round(7 * p.scale)),
    );
    if (i === 4) {
      const size = Math.max(3, Math.round(24 * p.scale));
      ctx.fillStyle = '#172348';
      ctx.fillRect(x - size * 2, y - size * 4, 4 * size, 4 * size);
      ctx.fillStyle = '#67ffe5';
      ctx.fillRect(x - size * 1.5, y - size * 2.5, 3 * size, size);
      ctx.fillRect(x - size * 0.5, y - size * 3.5, size, 3 * size);
    }
  }
  ctx.restore();
}

export function drawMechanics(ctx, run, x, y) {
  const bay = run.club.pit;
  if (bay.started == null || bay.done || run.crash) return;
  const age = run.elapsed - bay.started;
  const bob = run.reducedMotion ? 0 : Math.round(Math.sin(age * 14) * 2);
  for (const side of [-1, 1]) {
    const tires = side === -1;
    const changingTires = age < workTime;
    if (!bay.paired && tires !== changingTires) continue;
    ctx.save();
    ctx.translate(x + side * 37, y);
    ctx.scale(side, 1);
    // High-visibility suit, helmet and dark visor.
    ctx.fillStyle = '#130c21';
    ctx.fillRect(-5, -9, 11, 10);
    ctx.fillRect(-5, -19 + bob, 11, 13);
    ctx.fillStyle = tires ? '#6af7ea' : '#ff85b9';
    ctx.fillRect(-4, -11 + bob, 8, 8);
    ctx.fillRect(-4, -18 + bob, 9, 7);
    ctx.fillStyle = '#381838';
    ctx.fillRect(-5, -16 + bob, 8, 4);
    ctx.fillStyle = '#fffad5';
    ctx.fillRect(-4, -16 + bob, 4, 1);
    ctx.fillRect(-9, -9 + bob, 8, 3);
    if (tires) {
      ctx.fillStyle = '#100f1b';
      ctx.fillRect(-12, -8, 7, 8);
      ctx.fillStyle = '#d6cbdf';
      ctx.fillRect(-11, -7, 5, 5);
      ctx.fillStyle = '#403058';
      ctx.fillRect(-10, -6 + bob, 3, 2);
    } else {
      ctx.fillStyle = '#f8e181';
      ctx.fillRect(-16, -9 + bob, 8, 2);
      ctx.fillRect(-13, -12 + bob, 2, 8);
    }
    ctx.restore();
  }
}
