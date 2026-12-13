// Demo data for a disposable development database. Deletes all application data first.
// Workouts and rides go through the same services the app uses, so they look exactly like
// workouts saved in the creator and rides recorded with Ride.
const { addDays, startOfDay } = require('date-fns');
const bcrypt = require('bcryptjs');

const TIME_ZONE = 'Europe/Oslo';
const HISTORY_DAYS = 42;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const { prisma } = await import('../lib/prisma.ts');
  const { workoutLibraryService } = await import('../lib/workout-library-service.ts');
  const { activityImportService } = await import('../lib/activity-import-service.ts');
  const { createStep, easyBetween, repeat, flattenCreatorTree } = await import('../lib/workout-creator/tree.ts');

  const steady = (duration, power, cue) => ({ ...createStep('steady', duration, power), ...(cue ? { cue } : {}) });
  const warmup = (duration = 600) => ({ ...createStep('ramp', duration, 50, 75, 'warmup'), cue: 'Spin easy and settle in' });
  const cooldown = (duration = 600) => createStep('ramp', duration, 65, 45, 'cooldown');

  const workouts = {
    endurance: {
      title: 'Endurance 75 min', summary: 'Steady zone 2. Keep the pedals turning smoothly.',
      items: [createStep('ramp', 300, 50, 65, 'warmup'), steady(3900, 68, 'Settle into a rhythm'), createStep('ramp', 300, 60, 45, 'cooldown')],
    },
    sweetSpot: {
      title: 'Sweet spot 3 × 12 min', summary: 'Hard enough to count, easy enough to repeat.',
      items: [warmup(), repeat(3, [steady(720, 90, 'Hold it steady')], easyBetween(240, 55)), cooldown()],
    },
    overUnders: {
      title: 'Over-unders 3 × 9 min', summary: 'Surge over threshold, then settle just under it.',
      items: [warmup(), repeat(3, [repeat(3, [steady(120, 95), steady(60, 105, 'Over')])], easyBetween(240, 55)), cooldown()],
    },
    vo2: {
      title: 'VO2 max 5 × 3 min', summary: 'Short, hard efforts with full recovery.',
      items: [warmup(900), repeat(5, [steady(180, 115, 'Go hard, stay smooth')], easyBetween(180)), cooldown()],
    },
    threshold: {
      title: 'Threshold 2 × 20 min', summary: 'Two long efforts just under FTP.',
      items: [warmup(), repeat(2, [steady(1200, 98, 'Even pressure')], easyBetween(300, 55)), cooldown()],
    },
    recovery: {
      title: 'Recovery spin 35 min', summary: 'Very easy. Flush the legs.',
      items: [steady(2100, 50, 'Keep it easy')],
    },
  };

  await prisma.activity.deleteMany();
  await prisma.block.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('demo1234', 12);
  const createUser = (email, name, ftpWatts, heartRateMaxBpm) => prisma.user.create({
    data: {
      email, name, passwordHash, onboardedAt: new Date(),
      performanceProfileJson: JSON.stringify({ version: 2, heartRateMaxBpm, cycling: { ftpWatts, thresholdHrBpm: null } }),
    },
  });
  const mara = await createUser('mara@demo.local', 'Mara Holt', 245, 190);
  const jonas = await createUser('jonas@demo.local', 'Jonas Berg', 290, 186);
  const sofie = await createUser('sofie@demo.local', 'Sofie Lind', 220, 194);

  const saveWorkout = async (ownerId, { title, summary, items }) => {
    const saved = await workoutLibraryService.saveForOwner(ownerId, { title, summary, structureJson: JSON.stringify({ version: 1, items }) });
    if (!saved.ok) throw new Error(`Could not save "${title}": ${saved.error}`);
    return saved;
  };

  // Saved in this order so the three newest (shown on Ride) are a good mix.
  for (const key of ['recovery', 'endurance', 'overUnders', 'vo2', 'threshold', 'sweetSpot']) await saveWorkout(mara.id, workouts[key]);

  // Shared workouts other athletes see in Community.
  for (const [owner, workout] of [
    [sofie, { title: 'Pyramid 1-2-3-2-1', summary: 'Climb up the ladder and back down.', items: [warmup(), ...[60, 120, 180, 120, 60].flatMap((duration) => [steady(duration, 110), createStep('rest', duration, 50)]), cooldown()] }],
    [jonas, { title: '40/20s', summary: 'Three sets of short, sharp efforts.', items: [warmup(), repeat(3, [repeat(8, [steady(40, 125)], easyBetween(20))], easyBetween(300, 55)), cooldown()] }],
  ]) {
    await saveWorkout(owner.id, workout);
    await prisma.session.updateMany({ where: { athleteId: owner.id, title: workout.title }, data: { publishedAt: new Date() } });
  }

  // Six weeks of Mara's rides, recorded second by second like Ride does.
  const rand = mulberry32(20261213);
  const ftp = 245;
  const weekPlan = [
    [1, 'sweetSpot', 6.5], [2, 'endurance', 17.5], [3, 'vo2', 6.5], [5, 'free', 8.5], [6, 'recovery', 9],
  ];
  const today = startOfDay(new Date());
  let saved = 0;
  for (let dayOffset = -HISTORY_DAYS; dayOffset <= 0; dayOffset += 1) {
    const day = addDays(today, dayOffset);
    const weekday = (day.getDay() + 6) % 7;
    const week = Math.floor((dayOffset + HISTORY_DAYS) / 7);
    const slot = weekPlan.find(([plannedDay]) => plannedDay === weekday);
    if (!slot || (week % 4 === 3 && slot[1] === 'vo2')) continue;
    const kind = slot[1] === 'sweetSpot' && week % 2 ? 'threshold' : slot[1] === 'vo2' && week % 2 ? 'overUnders' : slot[1];

    const profile = kind === 'free' ? freeRideProfile(rand) : flattenCreatorTree(workouts[kind].items).map((block) => ({
      durationSec: block.durationSec,
      startPct: block.target ? (block.rampDirection === 'down' ? block.target.high : block.target.low) : 62,
      endPct: block.target ? (block.rampDirection === 'down' ? block.target.low : block.target.high) : 62,
    }));
    const points = ridePoints(profile, ftp, rand);
    const durationSec = points.length;
    const startedAt = new Date(day.getTime() + slot[2] * 3600_000 + Math.round(rand() * 600) * 1000);
    const distanceMeters = Math.round(points[points.length - 1].distanceMeters);
    const result = await activityImportService.importForUser(mara.id, {
      title: kind === 'free' ? 'Free ride' : workouts[kind].title,
      sport: 'BIKING', recorder: 'ride', standalone: true,
      startedAt: startedAt.toISOString(), durationSec, distanceMeters, elevationGainMeters: null, points,
    }, { timeZone: TIME_ZONE });
    if (!result.ok) throw new Error(`Could not save a ride: ${result.error}`);
    if (rand() < 0.35) {
      const notes = ['Legs felt good today.', 'Tough last rep, but held the power.', 'Easy spin with a podcast.', 'Hot room. More fan next time.'];
      await prisma.activity.update({ where: { id: result.activityId }, data: { notes: notes[Math.floor(rand() * notes.length)], rpe: 3 + Math.floor(rand() * 5) } });
    }
    saved += 1;
  }

  console.log(`Seeded 3 accounts, ${Object.keys(workouts).length + 2} workouts and ${saved} rides.`);
  await prisma.$disconnect();
}

/** A free ride: rolling efforts with a few surges. */
function freeRideProfile(rand) {
  const blocks = [{ durationSec: 600, startPct: 50, endPct: 70 }];
  for (let index = 0; index < 8; index += 1) {
    const pct = 62 + Math.round(rand() * 18);
    blocks.push({ durationSec: 240 + Math.round(rand() * 240), startPct: pct, endPct: pct });
    if (rand() < 0.4) blocks.push({ durationSec: 30 + Math.round(rand() * 30), startPct: 120, endPct: 120 });
  }
  blocks.push({ durationSec: 300, startPct: 60, endPct: 45 });
  return blocks;
}

/** One sample per second: power follows the target with a trainer's lag and a rider's wobble. */
function ridePoints(profile, ftp, rand) {
  const points = [];
  let power = 0.45 * ftp;
  let heartRate = 92;
  let distanceMeters = 0;
  let wobble = 0;
  for (const block of profile) {
    for (let second = 0; second < block.durationSec; second += 1) {
      const pct = block.startPct + (block.endPct - block.startPct) * (second / block.durationSec);
      wobble = wobble * 0.9 + (rand() - 0.5) * 6;
      power += (pct / 100 * ftp - power) * 0.35;
      const watts = Math.max(0, Math.round(power + wobble));
      heartRate += (88 + 82 * Math.min(1.2, watts / ftp) - heartRate) / 35;
      const cadence = Math.round((pct >= 105 ? 96 : pct <= 55 ? 82 : 89) + (rand() - 0.5) * 4);
      const speed = Math.cbrt(Math.max(watts, 20) / 0.3);
      distanceMeters += speed;
      points.push({
        elapsedSec: points.length,
        powerWatts: watts,
        heartRateBpm: Math.round(heartRate),
        cadenceRpm: cadence,
        speedMetersPerSecond: Math.round(speed * 100) / 100,
        distanceMeters: Math.round(distanceMeters * 10) / 10,
      });
    }
  }
  return points;
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
