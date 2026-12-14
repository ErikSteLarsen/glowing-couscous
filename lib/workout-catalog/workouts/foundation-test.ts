import type { CatalogItem, CatalogStep, CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool, paras } from './foundation-steps.ts';

/** One-minute ramp-test steps from `startPct`, rising `stepPct` each minute. */
function rampSteps(
  startPct: number,
  stepPct: number,
  count: number,
): CatalogStep[] {
  return Array.from({ length: count }, (_, i) => {
    const pct = startPct + i * stepPct;
    return work(
      1,
      pct,
      i === 0 ? "Ramp starts here. Steps rise every minute." : undefined,
    );
  });
}

const rampItems: CatalogItem[] = rampSteps(50, 6, 21);

export const testWorkouts: CatalogWorkout[] = [
  {
    slug: "step-ramp-test",
    name: "Step Ramp Test",
    category: "test",
    level: "intermediate",
    summary:
      "A one-minute-step ramp that rises 6% every minute until you cannot hold the target.",
    description: paras(
      "Purpose: a short, convenient way to estimate FTP and track fitness over time. It needs only about 30 minutes and is less mentally demanding than a long steady test.",
      "How FTP is estimated: after warming up, power rises by about 6% of your current FTP every minute from 50%. Stop when you can no longer hold the target power at your chosen cadence. FTP is estimated as roughly 75% of your best full-minute average power. For example, a best minute of 320 W estimates an FTP near 240 W.",
      "Execution: do not use a high cadence to cheat; stay between 85 and 100 rpm. Keep hands light and breathing deep. Stay seated until the end. Use ERG mode so the trainer holds each step exactly. Stop when you cannot maintain the target for the minute, and use the cooldown. The test is only reliable if you start fresh, so take an easy day beforehand.",
      "Pacing and plan: retest every 4-8 weeks. Because the starting FTP sets the steps, a very wrong estimate can make the test too short or too long; the 21 steps reach 170%, which should cover most riders. Scaling: advanced riders with a low FTP estimate may reach the last step; if so, hold on and stop at 170%.",
    ),
    tags: ["indoor", "test", "ramp", "ftp", "short"],
    items: [
      warm(6, 40, 55, "Easy spin. Prepare to start the ramp.", [85, 95]),
      ...rampItems,
      cool(
        5,
        50,
        35,
        "Stop when you cannot hold the target. Spin easy and recover.",
      ),
    ],
  },
  {
    slug: "twenty-minute-ftp-test-66",
    name: "Twenty-Minute FTP Test",
    category: "test",
    level: "advanced",
    summary:
      "A full warm-up, a five-minute blowout and then twenty minutes of the best even effort you can sustain.",
    description: paras(
      "Purpose: estimate FTP from your best sustainable 20-minute effort. It is harder to pace than a ramp test but rewards good pacing and reflects real long-effort power.",
      "How FTP is estimated: your average power for the 20-minute effort multiplied by 0.95 gives the FTP estimate. The five-minute blowout earlier in the session depletes fast-acting energy stores so the 20-minute effort measures steady power rather than a fresh anaerobic burst.",
      "Execution: warm up thoroughly, including the three one-minute fast spin-ups. Ride the five-minute blowout hard, but do not collapse; then ten minutes easy. For the 20-minute effort, start slightly conservative and aim for the highest power you can hold evenly. Settle into a rhythm in the first three minutes, hold steady through the middle, and empty yourself in the last five. Cadence 85-95 rpm. Turn ERG mode off for the test so you can choose your own power; the target shown is only a placeholder at 100% of your current FTP.",
      "When in plan: every 6-8 weeks, after an easy day or two. Avoid fast starts: if your first five minutes are far above your average, you will fade. Scaling: if you struggle with pacing, use the ramp test or the 8-minute test instead.",
    ),
    tags: ["indoor", "test", "ftp", "long"],
    items: [
      warm(10, 45, 70, "Gradual build. Loosen up.", [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, "Fast spin-up. Quick legs.", [100, 110]),
          easy(1, 50, "Easy spin.", [85, 90]),
        ],
      },
      easy(5, 50, "Easy. Get ready.", [85, 90]),
      work(
        5,
        115,
        "Blowout. Hard but controlled; do not sprint the start.",
        [90, 100],
      ),
      easy(10, 50, "Spin easy. Recover fully before the test.", [85, 90]),
      work(
        20,
        100,
        "The test. Start conservatively; ride as hard as you can sustain, evenly. Turn ERG off and empty the tank in the last 5 minutes.",
        [85, 95],
      ),
      cool(10, 55, 40, "Spin easy and breathe. Well done."),
    ],
  },
  {
    slug: "double-eight-test-56",
    name: "Double Eight Test",
    category: "test",
    level: "intermediate",
    summary:
      "Two eight-minute all-out efforts separated by ten minutes of recovery, used to estimate FTP.",
    description: paras(
      "Purpose: a shorter alternative to the 20-minute test that is easier to pace because each effort is brief and you get a second try.",
      "How FTP is estimated: take the higher of the two eight-minute averages and multiply by 0.90. Both efforts are ridden at a hard, evenly paced intensity; the second rarely beats the first by much, which gives a sanity check.",
      "Execution: warm up carefully, including the spin-ups. Start each eight-minute effort at a power you believe you can hold to the end, pace evenly and finish with everything you have in the last minute. Cadence 90-100 rpm. Recover completely during the ten-minute easy spin. Turn ERG mode off for the efforts; the target of 105% is only a placeholder.",
      "When in plan: every 6-8 weeks on a fresh day. Scaling: use alongside a ramp test to cross-check your numbers, and be cautious if the two eight-minute averages differ by more than about 5%.",
    ),
    tags: ["indoor", "test", "ftp", "8-minute"],
    items: [
      warm(10, 45, 70, "Gradual build. Loosen up.", [85, 95]),
      {
        repeat: 3,
        steps: [
          work(1, 90, "Fast spin-up. Quick legs.", [100, 110]),
          easy(1, 50, "Easy spin.", [85, 90]),
        ],
      },
      easy(4, 50, "Easy. Get ready.", [85, 90]),
      work(
        8,
        105,
        "Test 1. Pace evenly; empty the tank in the last minute. Turn ERG off.",
        [90, 100],
      ),
      easy(10, 50, "Easy spin. Recover fully.", [85, 90]),
      work(
        8,
        105,
        "Test 2. Same discipline; give everything in the last minute.",
        [90, 100],
      ),
      cool(10, 55, 40, "Spin easy. Good work."),
    ],
  },
];
