import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool } from './foundation-steps.ts';

export const enduranceWorkouts: CatalogWorkout[] = [
  {
    slug: "steady-aerobic-hour-60",
    name: "Steady Aerobic Hour",
    category: "endurance",
    level: "beginner",
    summary:
      "A single steady hour at an easy aerobic pace for building a base.",
    tags: ["indoor", "base", "endurance", "beginner-friendly"],
    items: [
      warm(10, 45, 62, "Build gradually. Spin easily.", [85, 95]),
      work(40, 65, "Steady and conversational. Smooth pedal stroke.", [85, 95]),
      cool(10, 60, 45),
    ],
  },
  {
    slug: "compact-aerobic-builder-45",
    name: "Compact Aerobic Builder",
    category: "endurance",
    level: "intermediate",
    summary:
      "A time-efficient 45-minute endurance ride with brief lifts to keep the aerobic system engaged.",
    tags: ["indoor", "short", "base", "time-crunched", "endurance"],
    items: [
      warm(10, 45, 65, undefined, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(8, 68, "Steady Z2. Breathe easy.", [88, 95]),
          work(1, 74, "Small lift. Same cadence.", [88, 95]),
        ],
      },
      cool(8, 60, 45),
    ],
  },
  {
    slug: "aerobic-base-90",
    name: "Aerobic Base 90 min",
    category: "endurance",
    level: "intermediate",
    summary:
      "Ninety minutes of steady Z2 with a slightly stronger second half.",
    tags: ["indoor", "base", "endurance", "long"],
    items: [
      warm(12, 45, 65, undefined, [85, 95]),
      work(33, 66, "Settle in. Easy breathing, relaxed hands.", [85, 95]),
      work(33, 70, "Slightly firmer, still steady.", [85, 95]),
      cool(12, 60, 45),
    ],
  },
  {
    slug: "stair-step-endurance-75",
    name: "Stair-Step Endurance",
    category: "endurance",
    level: "intermediate",
    summary:
      "A progressive 75-minute endurance ride that climbs from 58% to 72% in four equal steps.",
    tags: ["indoor", "base", "endurance", "progressive"],
    items: [
      warm(10, 45, 58, undefined, [85, 95]),
      work(15, 58, "Step 1. Very comfortable.", [88, 95]),
      work(15, 63, "Step 2. Light work.", [88, 95]),
      work(15, 68, "Step 3. Solid aerobic.", [88, 95]),
      work(15, 72, "Step 4. Top of Z2. Stay smooth.", [88, 95]),
      cool(5, 55, 45),
    ],
  },
  {
    slug: "endurance-with-tempo-touches-90",
    name: "Endurance with Tempo Touches",
    category: "endurance",
    level: "intermediate",
    summary:
      "Ninety minutes of Z2 with three 10-minute tempo blocks at 80% to bridge into harder work.",
    tags: ["indoor", "base", "endurance", "tempo", "long"],
    items: [
      warm(12, 45, 65, undefined, [85, 95]),
      {
        repeat: 3,
        steps: [
          work(10, 80, "Tempo. Controlled and rhythmic.", [85, 95]),
          easy(8, 60, "Back to easy. Drink and breathe.", [85, 95]),
        ],
      },
      work(12, 65, "Steady Z2 to finish.", [85, 95]),
      cool(12, 60, 45),
    ],
  },
  {
    slug: "two-hour-aerobic-steady-120",
    name: "Two-Hour Aerobic Steady",
    category: "endurance",
    level: "intermediate",
    summary:
      "Two hours of Z2 with a stronger middle block to build durability.",
    tags: ["indoor", "long", "base", "endurance"],
    items: [
      warm(15, 45, 65, undefined, [85, 95]),
      work(30, 65, "Easy start. Fuel early.", [85, 95]),
      work(40, 70, "Firm but steady aerobic.", [85, 95]),
      work(20, 65, "Settle back. Stay smooth.", [85, 95]),
      cool(15, 60, 45),
    ],
  },
  {
    slug: "endurance-waves-110",
    name: "Endurance Waves",
    category: "endurance",
    level: "advanced",
    summary:
      "Six repeats of ten minutes at 66% rolling into five minutes at 74% for a varied long endurance ride.",
    tags: ["indoor", "long", "base", "endurance", "variable"],
    items: [
      warm(12, 45, 65, undefined, [85, 95]),
      {
        repeat: 6,
        steps: [
          work(10, 66, "Lower wave. Easy and flowing.", [88, 95]),
          work(5, 74, "Upper wave. Firm but under control.", [88, 95]),
        ],
      },
      cool(8, 60, 45),
    ],
  },
  {
    slug: "long-aerobic-day-150",
    name: "Long Aerobic Day",
    category: "endurance",
    level: "advanced",
    summary:
      "Two and a half hours of steady endurance with a gentle alternation between 62% and 68%.",
    tags: ["indoor", "long", "base", "endurance"],
    items: [
      warm(15, 45, 62, undefined, [85, 95]),
      work(30, 62, "Easy start. Eat and drink early.", [85, 95]),
      work(30, 68, "Steady Z2.", [85, 95]),
      work(30, 62, "Ease back. Check your posture.", [85, 95]),
      work(30, 68, "Steady Z2. Stay smooth.", [85, 95]),
      cool(15, 60, 45),
    ],
  },
  {
    slug: "long-progressive-build-165",
    name: "Long Progressive Build",
    category: "endurance",
    level: "advanced",
    summary:
      "A 165-minute endurance ride that rises from 60% to 72% in four blocks for late-ride strength.",
    tags: ["indoor", "long", "base", "endurance", "progressive"],
    items: [
      warm(15, 45, 60, undefined, [85, 95]),
      work(35, 60, "Block 1. Very easy; save it.", [85, 95]),
      work(35, 65, "Block 2. Settle in.", [85, 95]),
      work(35, 68, "Block 3. Steady aerobic.", [85, 95]),
      work(35, 72, "Block 4. Strong but sustainable.", [85, 95]),
      cool(10, 60, 45),
    ],
  },
  {
    slug: "three-hour-base-ride-180",
    name: "Three-Hour Base Ride",
    category: "endurance",
    level: "advanced",
    summary:
      "A three-hour steady endurance ride with short easy breaks to reset between blocks.",
    tags: ["indoor", "long", "base", "endurance", "volume"],
    items: [
      warm(15, 45, 62, undefined, [85, 95]),
      work(45, 65, "Block 1. Calm and steady.", [85, 95]),
      easy(5, 55, "Easy break. Eat and drink.", [85, 90]),
      work(45, 68, "Block 2. Smooth and relaxed.", [85, 95]),
      easy(5, 55, "Easy break. Stretch your back.", [85, 90]),
      work(50, 66, "Block 3. Finish strong but controlled.", [85, 95]),
      cool(15, 60, 45),
    ],
  },
];
