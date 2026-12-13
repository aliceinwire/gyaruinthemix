import { sceneForStage } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { distanceAt, PLAYER_Z } from './route.js';

export const meetCopy = {
  ja: {
    meetTitle: '街の走行会',
    meetGuide:
      '街ごとにチケット＋1、ライバルに勝つと＋2。リレーは2人連続で抜こう！ 観客8人ごとにボーナス点アップ',
    meetCrowd: '観客',
    meetTickets: 'チケット',
    meetDuel: '対決',
    meetRelay: 'リレー',
    meetGive: '地元に引き継ぐ',
    meetReset:
      '同じ形式で2勝したら地元へ。観客と勝ち星はリセット、チケットは1枚に戻るけど、この形式はずっと無料やで',
    meetFree: '無料',
    meetGather: 'ハートで観客を集めよ',
  },
  en: {
    meetTitle: 'Local race meet',
    meetGuide:
      'Earn 1 ticket per city and 2 per rival. Pass two in a row to win a relay. Every 8 fans raise your bonus.',
    meetCrowd: 'Fans',
    meetTickets: 'Tickets',
    meetDuel: 'Duel',
    meetRelay: 'Relay',
    meetGive: 'Hand over',
    meetReset:
      'After 2 wins, hand a format to the local club to host it free forever. Reset fans and wins. Restart with 1 ticket.',
    meetFree: 'Free',
    meetGather: 'Collect hearts for fans',
  },
  it: {
    meetTitle: 'Raduno locale',
    meetGuide:
      'Ottieni 1 biglietto per città e 2 per rivale battuta. Superane due di fila nella staffetta. Ogni 8 tifosi aumenta il bonus punti.',
    meetCrowd: 'Tifosi',
    meetTickets: 'Biglietti',
    meetDuel: 'Duello',
    meetRelay: 'Staffetta',
    meetGive: 'Cedi al club',
    meetReset:
      'Dopo 2 vittorie, cedi la gara al club per organizzarla gratis per sempre. Riparti con un biglietto, senza tifosi né vittorie.',
    meetFree: 'Gratis',
    meetGather: 'Raccogli cuori per i tifosi',
  },
};

const formats = ['Duel', 'Relay'];
const goal = (format) => (format === 'Relay' ? 2 : 1);

export function createMeet(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.meet.');
  const count = (key, max, base = 0) =>
    Math.min(max, Math.max(base, Math.floor(Number(db.read(key)) || 0)));
  const tickets = () => count('tickets', 99, 1);
  const fans = () => count('fans', 24);
  const wins = (format) => count('wins.' + format, 2);
  const cost = (format) =>
    db.read('club.' + format) === '1' ? 0 : format === 'Relay' ? 3 : 1;
  const canRelay = (roster) =>
    roster.invited.length >= 2 && tickets() >= cost('Relay');
  const booking = (roster) =>
    db.read('format') === 'Relay' && canRelay(roster) ? 'Relay' : 'Duel';

  return {
    menu(t, { garage }) {
      const roster = garage.rivals();
      const selected = booking(roster);
      const actions = formats.map((id) => ({
        id,
        label:
          t('meet' + id) +
          ' · ' +
          (cost(id)
            ? t('meetTickets') + ' ' + cost(id) + ' · ' + wins(id) + '/2'
            : t('meetFree')),
        selected: id === selected,
        disabled: id === 'Relay' && !canRelay(roster),
      }));
      for (const id of formats)
        if (cost(id) && wins(id) === 2)
          actions.push({
            id: 'give' + id,
            label: t('meetGive') + ' · ' + t('meet' + id),
          });
      const text = [
        t('meetCrowd') +
          ' ' +
          fans() +
          ' · ' +
          t('meetTickets') +
          ' ' +
          tickets(),
        t('meetGuide'),
      ];
      if (formats.some(cost)) text.push(t('meetReset'));
      return { title: t('meetTitle'), text: text.join(' '), actions };
    },
    act(id, { garage }) {
      if (id === 'Duel' || (id === 'Relay' && canRelay(garage.rivals())))
        db.write('format', id);
      const gift = formats.find((format) => id === 'give' + format);
      if (!gift || !cost(gift) || wins(gift) < 2) return;
      db.write('club.' + gift, '1');
      db.write('format', gift);
      db.write('fans', '0');
      db.write('tickets', '1');
      for (const format of formats) db.write('wins.' + format, '0');
    },
    begin(run) {
      const road = sceneForStage(run.checkpoint, run.routeChoices);
      const format = booking(run.rivals);
      run.club.state = {
        city: road.name,
        format,
        target: road.index === 0 ? 0 : goal(format),
        count: 0,
        fee: cost(format),
        fans: fans(),
        gate: road.start + 2,
      };
    },
    beforeRival(run, { road }) {
      const s = run.club.state;
      if (
        s.target !== 2 ||
        s.count !== 1 ||
        !run.duel?.closed ||
        run.duel.phase !== 'won'
      )
        return;
      // Give the first car its normal exit animation before starting the next leg.
      const next = run.rivals.invited.find((r) => r.id !== s.first);
      if (!next || road.end - run.progress < 5) return;
      s.original = run.rivals;
      run.rivals = { ...run.rivals, preferred: next };
      run.duel = null;
      s.gate = run.progress + 1.5;
    },
    tick(run, { won }) {
      const s = run.club.state;
      if (s.original && run.duel) {
        run.rivals = s.original;
        s.original = null;
        s.second = true;
      }
      if (!won || s.count >= s.target || s.first === won.id) return;
      s.first ??= won.id;
      s.count++;
      if (s.count === s.target) {
        s.bonus = (1 + Math.floor(s.fans / 8)) * 250 * s.target;
        run.score += s.bonus;
      }
    },
    finish(run, result) {
      const s = run.club.state;
      if (s.settled || s.city !== result.name) return;
      s.settled = true;
      // A shortened road can end before a second driver reaches the grid.
      const fee = !s.target
        ? 0
        : s.target === 2 && s.count === 1 && !s.second
          ? Math.min(s.fee, cost('Duel'))
          : s.fee;
      db.write(
        'tickets',
        String(Math.min(99, tickets() + 1 + 2 * s.count - fee)),
      );
      db.write(
        'fans',
        String(
          Math.min(24, fans() + 1 + 2 * s.count + Math.min(2, result.hearts)),
        ),
      );
      if (s.target && s.count === s.target)
        db.write('wins.' + s.format, String(Math.min(2, wins(s.format) + 1)));
      return { key: 'meetCrowd', value: fans() };
    },
    cue(run, t) {
      const s = run.club.state;
      if (!s.target) return t('meetGather');
      return (
        t('meet' + s.format) +
        ' ' +
        s.count +
        '/' +
        s.target +
        (s.bonus ? ' · +' + s.bonus : '')
      );
    },
  };
}

// Sort the line and both pennants with the roadside scenery at their actual depth.
export function meetGate(run) {
  const world = PLAYER_Z + distanceAt(run.club.state.gate);
  const z = world - distanceAt(run.progress);
  if (z >= 20 && z <= 450) return { type: 'meet', z, world };
}

export function drawMeet(ctx, run, project, text) {
  const s = run.club.state;
  const gate = meetGate(run);
  if (!gate) return;
  const { z } = gate;
  const { center, half, y, scale } = project(z);
  const color = s.target === 2 ? '#65f6df' : '#ff81b6';
  ctx.save();
  ctx.translate(Math.round(center), Math.round(y));
  ctx.scale(scale, scale);
  const width = half / scale;
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = (i + Math.floor(i / 16)) % 2 ? '#eeeecc' : '#221133';
    ctx.fillRect(
      (((i % 16) - 8) * width) / 8,
      i < 16 ? -6 : -3,
      width / 8 + 1,
      3,
    );
  }
  for (const side of [-1, 1]) {
    const x = side * (width + 4);
    ctx.fillStyle = '#eeeecc';
    ctx.fillRect(x, -78, 3, 78);
    const left = x + (side < 0 ? -80 : 3);
    ctx.fillStyle = '#221133';
    ctx.fillRect(left, -78, 80, 30);
    ctx.fillStyle = color;
    ctx.fillRect(left, -78, 80, 4);
    ctx.fillRect(left, -53, 80, 5);
    text(ctx, s.city, left + 5, -72, 9);
    text(
      ctx,
      s.target ? s.format : 'MEET',
      left + 5,
      -62,
      s.target === 2 ? 10 : 21,
    );
    for (let i = 0; i < 2 + Math.floor(s.fans / 4); i++) {
      const px = x + side * (10 + i * 12);
      ctx.fillStyle = i % 2 ? '#ffeeaa' : '#dd9977';
      ctx.fillRect(px, -24, 8, 8);
      ctx.fillStyle = i % 2 ? color : '#7777cc';
      ctx.fillRect(px - 1, -16, 10, 16);
      ctx.fillRect(px + side * 7, -27, 3, 16);
    }
  }
  ctx.restore();
}
