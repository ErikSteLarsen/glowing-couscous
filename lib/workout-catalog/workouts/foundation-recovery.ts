import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

export const recoveryWorkouts: CatalogWorkout[] = [
  {
    slug: "gentle-spin-30",
    name: "Gentle Spin",
    category: "recovery",
    level: "beginner",
    summary:
      "A 30-minute conversational spin to loosen the legs without adding fatigue.",
    tags: ["indoor", "short", "recovery", "easy", "beginner-friendly"],
    items: [
      warm(
        5,
        40,
        50,
        "Spin up gradually. Loose grip, relaxed shoulders.",
        [85, 95],
      ),
      work(20, 50, "Conversational pace. You could sing along.", [85, 95]),
      cool(5, 50, 40, "Soft pedalling. Done."),
    ],
  },
  {
    slug: "legs-flush-45",
    name: "Legs Flush",
    category: "recovery",
    level: "beginner",
    summary:
      "A 45-minute very easy ride with a slightly firmer middle to shake out heavy legs.",
    tags: ["indoor", "recovery", "easy", "beginner-friendly"],
    items: [
      warm(5, 40, 50, undefined, [85, 95]),
      work(15, 50, "Easy. Let the legs turn over by themselves.", [85, 95]),
      work(
        10,
        55,
        "Slightly firmer, but still easy and conversational.",
        [85, 95],
      ),
      work(10, 50, "Back to very easy.", [85, 95]),
      cool(5, 50, 40),
    ],
  },
  {
    slug: "recovery-spin-with-cadence-play-45",
    name: "Recovery Spin with Cadence Play",
    category: "recovery",
    level: "intermediate",
    summary:
      "Forty-five easy minutes with a smooth one-minute spin every five minutes to keep pedalling fluid.",
    tags: ["indoor", "recovery", "cadence", "easy"],
    items: [
      warm(5, 40, 50, undefined, [85, 90]),
      {
        repeat: 6,
        steps: [
          work(4, 50, "Easy, relaxed legs.", [85, 90]),
          work(1, 53, "Spin it quick and light. No bouncing.", [105, 110]),
        ],
      },
      work(5, 50, "Easy again. Keep it loose.", [85, 90]),
      cool(5, 50, 40),
    ],
  },
  {
    slug: "day-after-reset-60",
    name: "Day-After Reset",
    category: "recovery",
    level: "beginner",
    summary:
      "A relaxed 60-minute ride to settle the body after a hard effort or long day.",
    tags: ["indoor", "recovery", "easy", "beginner-friendly"],
    items: [
      warm(5, 40, 50, undefined, [85, 95]),
      work(20, 50, "Very easy. This is recovery, not training.", [85, 95]),
      work(10, 55, "Top of the range. Stay conversational.", [85, 95]),
      work(15, 50, "Easy again.", [85, 95]),
      work(5, 48, undefined, [85, 95]),
      cool(5, 48, 40),
    ],
  },
  {
    slug: "loosen-up-spin-ups-30",
    name: "Loosen-Up Spin-Ups",
    category: "recovery",
    level: "intermediate",
    summary:
      "A short recovery ride with five 1-minute fast-leg spin-ups to refresh stiff legs.",
    tags: ["indoor", "short", "recovery", "cadence"],
    items: [
      warm(5, 40, 50, undefined, [85, 90]),
      {
        repeat: 5,
        steps: [
          work(1, 52, "Spin up smoothly. Quiet upper body.", [100, 110]),
          easy(3, 48, "Settle back and breathe.", [85, 90]),
        ],
      },
      cool(5, 48, 40),
    ],
  },
  {
    slug: "slow-roll-75",
    name: "Slow Roll",
    category: "recovery",
    level: "intermediate",
    summary:
      "A 75-minute very easy ride for recovery weeks when you want time on the bike without stress.",
    tags: ["indoor", "long", "recovery", "easy", "base"],
    items: [
      warm(5, 40, 52, undefined, [85, 95]),
      work(30, 52, "Easy and relaxed. Drink regularly.", [85, 95]),
      work(30, 55, "Still easy. Do not let it creep up.", [85, 95]),
      cool(10, 52, 40, "Soft spin to finish."),
    ],
  },
];
