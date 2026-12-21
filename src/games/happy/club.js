import { profileStorage } from './profile-storage.js';
import { cityNamed, sceneForStage } from './itinerary.js';
import { createTeam } from './club-team.js';
import { createPit } from './club-pit.js';
import { createShow } from './club-show.js';
import { createSeries } from './club-series.js';
import { createProject } from './club-project.js';
import { createMeet } from './club-meet.js';

const lastRoad = cityNamed('KAGOSHIMA').index;

export function createClub(storage, { garage, tour }) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.');
  const team = createTeam(storage);
  const pit = createPit(storage);
  const show = createShow(storage);
  const series = createSeries(storage);
  const project = createProject(storage);
  const meet = createMeet(storage);
  const systems = { series, team, meet, show, pit, project };
  const context = () => ({
    garage,
    car: garage.active(),
    record: tour.state(),
  });

  // One traffic pass and one rival simulation per frame. A teammate can
  // lead into a duel, and a relay can invite a second driver after a win.
  const activity = {
    beforeTraffic(run, frame) {
      show.beforeTraffic(run, frame);
      if (!run.club.show.ramp?.started) pit.beforeTraffic(run, frame);
    },
    beforeRival(run, frame) {
      pit.beforeRival(run, frame);
      if (team.beforeRival(run, frame)) return true;
      meet.beforeRival(run, frame);
      return false;
    },
    tick(run, frame) {
      show.tick(run, frame);
      pit.tick(run, frame);
      team.tick(run, frame);
      meet.tick(run, frame);
      series.tick(run, frame);
      project.tick(run, frame);
    },
    teammateCue: team.teammateCue,
    cue(run, t) {
      const { show: stunt, pit: bay, meet: race } = run.club;
      if (stunt.ramp?.started || run.elapsed - stunt.landed < 1)
        return show.cue(run, t);
      if (run.club.servicing || run.elapsed - bay.done < 1.2)
        return pit.cue(run, t);
      if (run.exitSign && !run.exitSign.committed) return '';
      if (run.chain.active || run.chain.burst) return '';
      return (
        show.cue(run, t) ||
        pit.cue(run, t) ||
        (race.target === 2 && race.count === 1 && run.duel?.closed
          ? meet.cue(run, t)
          : '')
      );
    },
  };

  function begin(run) {
    run.club = null;
    run.airborne = false;
    run.jumpLift = 0;
    if (run.trial) return;
    series.reset();
    if (run.checkpoint > lastRoad || run.status === 'finished' || run.voyage)
      return;
    const leg = (run.club = {
      activity,
      index: run.checkpoint,
      passes: 0,
      hearts: run.hearts,
      win: null,
    });
    const ctx = context();
    const road = sceneForStage(run.checkpoint, run.routeChoices);
    // Alternate team leads with longer relay roads. Short roads leave
    // the full approach to the challenger.
    ctx.teamLead = road.end - road.start >= 17 && road.index % 2 === 1;
    for (const system of Object.values(systems)) system.begin(run, ctx);
    if (
      leg.series.bank ||
      leg.shop.project?.stage >= 2 ||
      leg.show.signature ||
      leg.show.split ||
      leg.show.landings ||
      leg.pit.paired ||
      leg.team.lead
    )
      run.tuned = true;
  }

  function finish(run, result) {
    const club = run.club;
    if (
      run.trial ||
      !club ||
      result?.index !== club.index ||
      (result.index >= run.checkpoint &&
        !(run.japan && run.status === 'finished'))
    )
      return;
    // Settle all progress behind one arrival receipt, even on a checkpoint retry.
    const receipt = 'arrival.' + run.driveId;
    const arrival = run.drive?.completed ?? result.index;
    if (Number(db.read(receipt) ?? -1) >= arrival) return;
    db.write(receipt, String(arrival));
    const leg = {
      name: result.name,
      index: result.index,
      hearts: Math.max(0, run.hearts - club.hearts),
      passes: club.passes,
      win: club.win,
    };
    // Keep the HUD to one short reward. Every system still receives the leg.
    for (const system of [show, pit, team, project, meet, series]) {
      const reward = system.finish(run, leg);
      if (reward && !result.clubReward) result.clubReward = reward;
    }
  }
  return {
    begin,
    finish,
    project,
    menu(t, id) {
      return systems[id].menu(t, context());
    },
    act(id, action) {
      if (Object.hasOwn(systems, id)) systems[id].act(action, context());
    },
  };
}
