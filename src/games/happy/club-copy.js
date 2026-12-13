import { teamCopy } from './club-team.js';
import { pitCopy } from './club-pit.js';
import { showCopy } from './club-show.js';
import { seriesCopy } from './club-series.js';
import { projectCopy } from './club-project.js';
import { meetCopy } from './club-meet.js';

export const clubCopy = {
  ja: {
    clubHeading: '走り方を選ぼ',
    club_tour: 'ツアー',
    club_team: 'チーム',
    club_pit: 'ピット',
    club_show: 'スタント',
    club_series: '選手権',
    club_project: 'レストア',
    club_meet: '走行会',
    clubTour:
      'いつもの旅に、仲間やジャンプをプラスできるで。どれを選んでも旅は続くよ',
    clubNext: '変更は次の街から。今は{mode}で走行中',
    clubRoads: '街を走るたびに遊べるで。海を渡る間はひと休み',
    clubTraffic: '一般車',
  },
  en: {
    clubHeading: 'Driving activities',
    club_tour: 'Tour',
    club_team: 'Team',
    club_pit: 'Pit crew',
    club_show: 'Stunts',
    club_series: 'League',
    club_project: 'Restore',
    club_meet: 'Host',
    clubTour:
      'Drive the regular tour or pick an activity. Your route and upgrades carry over.',
    clubNext: 'Driving · {mode}. Changes start in the next city.',
    clubRoads: 'Activities are available on city roads and pause at sea.',
    clubTraffic: 'Traffic',
  },
  it: {
    clubHeading: 'Scegli come correre',
    club_tour: 'Tour',
    club_team: 'Squadra',
    club_pit: 'Box',
    club_show: 'Acrobazie',
    club_series: 'Serie',
    club_project: 'Restauro',
    club_meet: 'Raduno',
    clubTour:
      'Continua il tour o scegli un’attività. Mantieni il percorso e le migliorie.',
    clubNext: 'In pista · {mode}. Le modifiche partono dalla prossima città.',
    clubRoads:
      'Le attività sono disponibili in città e si fermano durante le traversate.',
    clubTraffic: 'Traffico',
  },
};
for (const [lang, copy] of Object.entries(clubCopy))
  for (const catalog of [
    teamCopy,
    pitCopy,
    showCopy,
    seriesCopy,
    projectCopy,
    meetCopy,
  ])
    Object.assign(copy, catalog[lang]);
