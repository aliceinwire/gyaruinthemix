import { profileStorage } from './profile-storage.js';
import { cityNamed } from './itinerary.js';
import { createTeam } from './club-team.js';
import { createPit } from './club-pit.js';
import { createShow } from './club-show.js';
import { createSeries } from './club-series.js';
import { createProject } from './club-project.js';
import { createMeet } from './club-meet.js';

const lastRoad = cityNamed('KAGOSHIMA').index;

export function createClub(storage, { garage, tour }) {
  const db = profileStorage(storage, 'gyaruinthemix.happy.club.v1.');
  const activities = {
    team: createTeam(storage),
    pit: createPit(storage),
    show: createShow(storage),
    series: createSeries(storage),
    project: createProject(storage),
    meet: createMeet(storage),
  };
  const context = () => ({
    garage,
    car: garage.active(),
    record: tour.state(),
  });
  function selected() {
    const id = db.read('selected');
    return Object.hasOwn(activities, id) ? id : 'tour';
  }

  // The mode and its rules stay with the current city until the next checkpoint.
  function begin(run) {
    run.club = null;
    run.airborne = false;
    run.jumpLift = 0;
    // Time trials suspend the tour. A fresh departure discards provisional league results.
    if (!run.trial) activities.series.reset();
    const id = run.japan?.activity ?? selected();
    if (
      run.trial ||
      id === 'tour' ||
      run.checkpoint > lastRoad ||
      run.status === 'finished'
    )
      return;
    const activity = activities[id];
    run.club = {
      id,
      activity,
      index: run.checkpoint,
      passes: 0,
      hearts: run.hearts,
      win: null,
    };
    // Keep scores earned with support equipment separate from stock records.
    run.tuned = true;
    activity.begin(run, context());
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
    // A recovered checkpoint or a second tab must not pay out the same leg again.
    const receipt = 'arrival.' + run.driveId;
    const last = Number(db.read(receipt) ?? -1);
    const arrival = run.drive?.completed ?? result.index;
    if (last >= arrival) return;
    db.write(receipt, String(arrival));
    const reward = club.activity.finish(run, {
      name: result.name,
      index: result.index,
      hearts: Math.max(0, run.hearts - club.hearts),
      passes: club.passes,
      win: club.win,
    });
    if (reward) result.clubReward = reward;
  }

  return {
    begin,
    finish,
    selected,
    select(id) {
      if (id === 'tour' || Object.hasOwn(activities, id))
        db.write('selected', id);
    },
    menu(t, mode = selected()) {
      return activities[mode]?.menu(t, context());
    },
    act(mode, action, active = selected()) {
      if (mode === active) activities[mode]?.act(action, context());
    },
  };
}
