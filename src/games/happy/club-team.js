import { CHAIN_GOAL } from './chain.js';
import { CARS } from './garage.js';
import { CITY_JUNCTIONS } from './itinerary.js';
import { profileStorage } from './profile-storage.js';
import { NAV, clamp } from './route.js';
import { RIVALS, rivalPullingAway, stepRival } from './rivals.js';

export const teamCopy = {
  ja: {
    teamTitle: 'チーム走行',
    teamAuto: '前の街で勝った相手',
    teamRecruit: 'ライバルに勝つと、次の街で先導してくれるで',
    teamDraft:
      '仲間の後ろについて矢印で抜くとチェイン満タン！ 3人そろったら3勝した子を主将にして、2人の特典を一緒に使えるで',
    teamCaptain: '主将にして2人編成へ',
    teamPair: '主将 {name} · 先導役を選んでな。2人分の特典がつくで',
    teamLoan: 'レンタカー',
    teamScout: 'もう一方の道を偵察',
    teamRace: '招待レース · 勝利＋500',
    teamService: '整備 · 耐久＋20',
    teamDispatch: '偵察係を配置して両方ゲット',
    teamBoth: '偵察係 · 招待＋整備',
    teamLead: '先導 {name} · {lane}車線へ',
    teamHold: 'そのまま矢印まで待って！',
    teamLaunch: '連携成功！ チェイン満タン',
    teamNext: '次はライバルやで',
    teamWin: '招待レース勝利＋500',
    teamBoost: 'ブースト＋{n}',
    teamRepair: '耐久＋{n}',
  },
  en: {
    teamTitle: 'Team drive',
    teamAuto: 'Last rival beaten',
    teamRecruit: 'Beat a rival to recruit her for the next city.',
    teamDraft:
      'Follow your teammate and pass on the arrow for a full chain. Recruit three drivers and promote a three-win leader to combine two crew perks.',
    teamCaptain: 'Promote to captain for two perks',
    teamPair: 'Captain {name} · Pick a leader. Both perks apply.',
    teamLoan: 'Loaner',
    teamScout: 'Scout the other exit',
    teamRace: 'Invitation · Win +500',
    teamService: 'Service · +20 HP',
    teamDispatch: 'Appoint dispatcher for both',
    teamBoth: 'Dispatch · Invite + service',
    teamLead: 'Follow teammate {name} · {lane} lane',
    teamHold: 'Stay in the wake until the arrow!',
    teamLaunch: 'Team pass! Full chain',
    teamNext: 'Rival ahead',
    teamWin: 'Invitation win +500',
    teamBoost: '+{n} boost',
    teamRepair: '+{n} HP',
  },
  it: {
    teamTitle: 'Gioco di squadra',
    teamAuto: 'Ultima rivale battuta',
    teamRecruit: 'Batti una rivale per averla in squadra nella prossima città.',
    teamDraft:
      'Segui la compagna e superala alla freccia per riempire la catena. Recluta tre pilote e nomina capitana una pilota con tre vittorie per unire due bonus.',
    teamCaptain: 'Nomina capitana per due bonus',
    teamPair:
      'Capitana {name} · Scegli chi guida il gruppo. Entrambi i bonus sono attivi.',
    teamLoan: 'Auto in prestito',
    teamScout: 'Esplora l’altra uscita',
    teamRace: 'Invito · Vittoria +500',
    teamService: 'Officina · +20 PV',
    teamDispatch: 'Nomina coordinatrice per entrambi',
    teamBoth: 'Coordinatrice · Invito e officina',
    teamLead: 'Segui la compagna {name} · {lane}',
    teamHold: 'Resta in scia fino alla freccia!',
    teamLaunch: 'Staffetta! Catena piena',
    teamNext: 'Arriva una rivale',
    teamWin: 'Vittoria su invito +500',
    teamBoost: '+{n} turbo',
    teamRepair: '+{n} PV',
  },
};

const parked = (ctx) =>
  CARS.find((id) => id !== ctx.car && ctx.garage.owns(id));
const otherExit = (fork, side) => (side === 1 ? fork.left : fork.right)[1];
const report = { race: 'teamRace', service: 'teamService', both: 'teamBoth' };

// The scout stays on the other carriageway. The two roads overlap near
// the split, so only reveal her after her full footprint clears our road.
export function drawScout(ctx, run, m, project, carArt) {
  const { fork, scout } = run.club.team;
  const side = fork && run.routeChoices[fork.id];
  if (!side || run.crash) return;
  const age = run.progress - fork.time;
  if (age < 0 || age >= 4) return;
  const p = project(62 + age * 32, m);
  const branch = NAV.forkAt(p.world);
  if (branch?.id !== fork.id || p.y > m.geometry.clipAt(p.z) + 1) return;
  const offset = NAV.branchOffset(branch, p.world, p.scale, run.routeChoices);
  const spread = Math.abs(offset) / p.half;
  if (spread <= 0.65) return;
  const lane = -side * clamp(1.5 - spread, -0.45, 0.65);
  const x = Math.round(p.center + offset + p.half * lane),
    y = Math.round(p.y);
  if (x < -16 || x > 336) return;
  const sprite = carArt(scout).cars[0];
  const w = Math.round(sprite.width * p.scale),
    h = Math.round(sprite.height * p.scale);
  ctx.save();
  ctx.globalAlpha *= clamp(
    Math.min(age * 4, (4 - age) * 2, (spread - 0.65) * 2),
  );
  ctx.fillStyle = '#120824';
  ctx.fillRect(x - Math.floor(w / 2), y - 1, w, 2);
  ctx.drawImage(sprite, x - Math.floor(w / 2), y - h, w, h);
  const head = Math.max(2, Math.round(14 * p.scale));
  ctx.fillStyle = '#623143';
  ctx.fillRect(x, y - h - 1, head, head);
  ctx.fillStyle = '#ffd97e';
  ctx.fillRect(x + 1, y - h - 1, head - 1, 1);
  ctx.restore();
}

export function teammateCue(run, t) {
  const { phase, rival, lane, teammate, assisted } = run.duel;
  if (!teammate) return '';
  if (phase === 'chase' && !rivalPullingAway(run))
    return t('teamLead')
      .replace('{name}', rival.name)
      .replace(
        '{lane}',
        t(lane < -0.5 ? 'left' : lane > 0.5 ? 'right' : 'middleLane'),
      );
  if (phase === 'drafting') return t('teamHold');
  if (phase === 'won' || phase === 'missed')
    return t(assisted ? 'teamLaunch' : 'teamNext');
  return '';
}

export function createTeam(storage) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.team.');
  function lineup({ record }) {
    const recruits = RIVALS.filter((r) => record.wins[r.id] > 0);
    const veteran = (r) => recruits.length >= 3 && record.wins[r.id] >= 3;
    const captain = recruits.find(
      (r) => r.id === db.read('captain') && veteran(r),
    );
    const drivers = recruits.filter((r) => r !== captain);
    const picked = drivers.find((r) => r.id === db.read('lead'));
    const lead =
      picked || drivers.find((r) => r.id === db.read('last')) || drivers[0];
    const posts = CITY_JUNCTIONS.filter((f) =>
      /^[0-9a-f]{24}\.-?1\.(race|service|both)$/.test(db.read('scout.' + f.id)),
    ).length;
    const dispatched = posts >= 2 && db.read('dispatch') === '1';
    const mission = dispatched
      ? 'both'
      : db.read('plan') === 'service'
        ? 'service'
        : 'race';
    return {
      drivers,
      captain,
      lead,
      picked,
      promote: !captain && lead && veteran(lead),
      posts,
      mission,
    };
  }

  function menu(t, ctx) {
    const { drivers, captain, lead, picked, promote, posts, mission } =
      lineup(ctx);
    const car = parked(ctx);
    const skill = ({ boost, health, score }) =>
      [
        boost && t('teamBoost').replace('{n}', boost),
        health && t('teamRepair').replace('{n}', health),
        score && '+' + score,
      ]
        .filter(Boolean)
        .join(' · ');
    const actions = drivers.map((r) => ({
      id: r.id,
      label: r.name + ' · ' + skill(r.assist),
      selected: r === picked,
    }));
    if (lead)
      actions.unshift({
        id: 'auto',
        label: t('teamAuto') + (picked ? '' : ' · ' + lead.name),
        selected: !picked,
      });
    if (promote)
      actions.push({
        id: 'captain',
        label: lead.name + ' · ' + t('teamCaptain'),
      });
    const team = captain
      ? t('teamPair').replace('{name}', captain.name)
      : t(lead ? 'teamDraft' : 'teamRecruit');
    if (mission !== 'both') {
      for (const id of ['race', 'service'])
        actions.push({ id, label: t(report[id]), selected: id === mission });
      if (posts >= 2)
        actions.push({ id: 'dispatch', label: t('teamDispatch') });
    }
    const scout =
      mission === 'both'
        ? t('teamBoth')
        : t('teamScout') + ' ' + Math.min(posts, 2) + '/2';
    return {
      title: t('teamTitle'),
      text: [team, t(car || 'teamLoan'), scout].join(' · '),
      actions,
    };
  }

  function act(id, ctx) {
    const { drivers, lead, promote, posts, mission } = lineup(ctx);
    if (id === 'auto' || drivers.some((r) => r.id === id)) db.write('lead', id);
    else if (id === 'captain' && promote) db.write('captain', lead.id);
    else if (id === 'dispatch' && posts >= 2) db.write('dispatch', '1');
    else if (mission !== 'both' && ['race', 'service'].includes(id))
      db.write('plan', id);
  }

  function begin(run, ctx) {
    const { lead, captain, drivers, mission } = lineup(ctx);
    const fork =
      !run.japan &&
      CITY_JUNCTIONS.find((f) => f.alternate.index === run.checkpoint);
    const side = fork && run.routeChoices[fork.id];
    const ticket = side && db.read('scout.' + fork.id);
    const invite =
      ticket &&
      Object.keys(report).find(
        (id) => ticket === [run.driveId, side, id].join('.'),
      );
    const car = parked(ctx);
    run.club.team = {
      scout: car ? ctx.garage.state(car).build : { id: 'sprint' },
      lead,
      crew: captain ? [lead, drivers.find((r) => r !== lead)] : [lead],
      mission,
      fork:
        !run.japan &&
        CITY_JUNCTIONS.find((f) => f.alternate.index === run.checkpoint + 1),
      invite,
      from: invite && otherExit(fork, side),
      start: run.elapsed,
    };
    if (
      ctx.teamLead === false ||
      (run.rivals.manual && run.rivals.preferred === lead)
    ) {
      run.club.team.lead = null;
      return;
    }
    if (
      lead &&
      (!run.rivals.preferred || run.rivals.preferred.id === lead.id)
    ) {
      const next = run.rivals.invited.find((r) => r.id !== lead.id);
      if (next) run.rivals = { ...run.rivals, preferred: next };
      else run.club.team.lead = null;
    }
  }

  // Use the rival's real body, wake and pass checks, without crediting a teammate
  // as a competitive win. Leave time for the challenger even if the tow is missed.
  function beforeRival(run, { road, control, pace, dt }) {
    const s = run.club.team;
    if (!s.lead || !road.index || run.trial) return false;
    if (!run.duel && road.end - run.progress < 10) {
      s.lead = null;
      return false;
    }
    const rivals = run.rivals;
    const prior = run.rivalVictory;
    if (!run.duel) run.rivals = { ...rivals, preferred: s.lead };
    stepRival(run, road, control, pace, dt);
    run.rivals = rivals;
    const duel = run.duel;
    if (!duel) return true;
    duel.teammate = true;
    if (run.rivalVictory !== prior) {
      duel.assisted = run.rivalVictory.slingshot;
      run.rivalVictory = prior;
      if (duel.assisted) {
        run.chain.points = CHAIN_GOAL;
        for (const { assist } of s.crew) {
          run.boost = Math.min(100, run.boost + (assist.boost ?? 0));
          run.health = Math.min(100, run.health + (assist.health ?? 0));
          run.score += assist.score ?? 0;
        }
      }
    }
    if (
      duel.ended === null &&
      duel.phase !== 'passing' &&
      (duel.age > 5 || road.end - run.progress < 8)
    ) {
      duel.phase = 'missed';
      duel.ended = run.elapsed - 1.7;
    }
    if (duel.closed) {
      run.duel = null;
      s.lead = null;
    }
    return true;
  }

  function tick(run, { won }) {
    const s = run.club.team;
    if (won && s.invite && s.invite !== 'service' && s.paid === undefined) {
      run.score += 500;
      s.paid = run.elapsed;
    }
  }

  function finish(run, result) {
    const { fork, mission } = run.club.team;
    if (run.trial) return;
    let reward;
    if (result.win) {
      db.write('last', result.win.id);
      reward = {
        key: 'club_team',
        value: RIVALS.find((r) => r.id === result.win.id).name,
      };
    }
    if (!fork || result.name !== fork.city) return reward;
    const side = run.routeChoices[fork.id];
    const key = 'scout.' + fork.id;
    if (![-1, 1].includes(side) || db.read(key)?.startsWith(run.driveId + '.'))
      return;
    if (mission !== 'race') run.health = Math.min(100, run.health + 20);
    db.write(key, [run.driveId, side, mission].join('.'));
    return { key: 'teamScout', value: otherExit(fork, side) };
  }

  function cue(run, t) {
    const { fork, from, invite, start, paid } = run.club.team;
    if (run.elapsed - paid < 2) return t('teamWin');
    if (invite && run.elapsed - start < 4)
      return from + ' · ' + t(report[invite]);
    if (
      fork &&
      run.routeEvent?.id === fork.id &&
      run.elapsed - run.routeEvent.at < 3
    )
      return t('teamScout') + ' · ' + otherExit(fork, run.routeEvent.side);
    return '';
  }
  return { menu, act, begin, beforeRival, tick, finish, cue, teammateCue };
}
