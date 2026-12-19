import { teamCopy } from './club-team.js';
import { pitCopy } from './club-pit.js';
import { showCopy } from './club-show.js';
import { seriesCopy } from './club-series.js';
import { projectCopy } from './club-project.js';
import { meetCopy } from './club-meet.js';

export const clubCopy = {
  ja: {
    clubHeading: 'ツアーの成績と特典',
    club_team: '仲間',
    clubTour:
      'ピンクのハートを取ったら隣の車線の金ハートを狙お！ 矢印の台でジャンプ、ライバルの後ろについたら合図で追い抜いてな',
    clubTraffic: '一般車',
  },
  en: {
    clubHeading: 'Tour standings and rewards',
    club_team: 'Teammate',
    clubTour:
      'Collect pink hearts to reveal gold ones in the next lane. Take the striped ramps to jump. Draft rivals and pass on the arrow.',
    clubTraffic: 'Traffic',
  },
  it: {
    clubHeading: 'Classifica e premi del tour',
    club_team: 'Compagna',
    clubTour:
      'Raccogli i cuori rosa per far apparire quelli dorati nella corsia vicina. Salta sulle rampe a strisce e supera le rivali in scia alla freccia.',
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
