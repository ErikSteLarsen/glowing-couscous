import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool, paras } from './foundation-steps.ts';

export const enduranceWorkouts: CatalogWorkout[] = [
  {
    slug: "steady-aerobic-hour-60",
    name: "Steady Aerobic Hour",
    category: "endurance",
    level: "beginner",
    summary:
      "A single steady hour at an easy aerobic pace for building a base.",
    description: paras(
      "Purpose: the foundational endurance session. A steady hour at 65% of FTP builds the aerobic engine with minimal fatigue.",
      "Physiology: riding in the endurance zone drives mitochondrial and capillary adaptations and improves fat oxidation. Intensity is low enough to recover quickly, so frequency matters more than effort.",
      "Execution: after a progressive warmup, hold 65% with a cadence of 85-95 rpm. You should be able to talk in full sentences. ERG mode keeps the effort honest and prevents drifting upward. If heart rate climbs steadily in the last 15 minutes, that is normal cardiac drift.",
      "When in plan: the staple of a base phase, two to four times a week. Scaling: new riders can start at 60%; stronger riders can push to 70% or extend the main block.",
    ),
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
    description: paras(
      "Purpose: get quality aerobic stimulus when you only have 45 minutes.",
      "Physiology: the base is steady Z2 work at 68%, with one-minute lifts to 74% to nudge aerobic stress slightly higher without leaving the endurance zone.",
      "Execution: ride each eight-minute block at 68% and 90 rpm. On the lift, increase effort by just a few percent and keep cadence the same. Use ERG mode and let it make the change for you.",
      "When in plan: busy weeks in a base phase. Scaling: skip the lifts for a pure steady ride, or add a fourth block to extend to about 55 minutes.",
    ),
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
    description: paras(
      "Purpose: a classic base-building ride that develops aerobic durability and the ability to sit comfortably for an extended time.",
      "Physiology: long sessions at 66-70% of FTP stress fat metabolism and slow-twitch fibres heavily, and they train the body to hold form and fuel use as fatigue grows.",
      "Execution: ride the first half at 66% and the second half at 70%, both at 85-95 rpm. Eat and drink on a schedule, about every 20 minutes. Keep ERG mode on to hold the pace evenly.",
      "When in plan: one to two times a week in base. Scaling: ride the whole block at 66% when tired, or at 72% when fresh.",
    ),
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
    description: paras(
      "Purpose: teach pacing and let the body ramp aerobic load gradually while staying inside the endurance zone.",
      "Physiology: starting low and finishing near the top of Z2 raises aerobic stress progressively. The last block, ridden pre-fatigued, builds durability at the same power.",
      "Execution: hold each 15-minute step steadily; ERG mode makes the transitions clean. Keep cadence at 88-95 rpm. The final step should feel like work but still be sustainable and nasal-breathing friendly.",
      "When in plan: mid base phase, once or twice a week. Scaling: cap the top step at 68% if tired, or lengthen each step to 20 minutes for a 95-minute ride.",
    ),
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
    description: paras(
      "Purpose: add a taste of tempo to a base ride to prepare for structured tempo and sweet-spot work.",
      "Physiology: the 80% blocks raise aerobic and glycolytic demand modestly and boost the ability to ride longer at higher power, while the easy riding between them preserves recovery.",
      "Execution: ride each tempo block at 80%, cadence 85-95 rpm, then settle back to 60% to recover fully for eight minutes. ERG mode is helpful because the changes are clear and long enough for it to follow.",
      "When in plan: late base. Scaling: reduce to two blocks for a shorter ride, or raise each block to 12 minutes for more stimulus.",
    ),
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
    description: paras(
      "Purpose: a long steady ride that builds aerobic endurance without needing hard efforts.",
      "Physiology: the 70% block deepens the aerobic stimulus, while the softer first and last blocks keep overall load manageable and teach fuelling and pacing.",
      "Execution: ride 65% for 30 minutes, 70% for 40 minutes, then 65% for 20. Keep cadence at 85-95 rpm and eat about 40-60 g of carbohydrate per hour. ERG mode is useful for even pacing across a long ride.",
      "When in plan: weekly long ride in base. Scaling: ride flat at 65% if tired or extend the middle block for longer sessions.",
    ),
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
    description: paras(
      "Purpose: add rhythm to a long ride so it holds attention and develops the ability to change pace without leaving the aerobic zone.",
      "Physiology: alternating 66% and 74% keeps the ride inside the endurance zone while the upper wave pushes aerobic stress slightly higher, and the lower wave allows recovery.",
      "Execution: stay seated and smooth through both parts of each wave, cadence 88-95 rpm. Resist the temptation to push the upper wave above 75%. ERG mode follows these transitions well.",
      "When in plan: a mid-base long ride. Scaling: do four waves for 90 minutes, or add a seventh for a longer session.",
    ),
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
    description: paras(
      "Purpose: build long-ride durability for riders preparing for events or high weekly volume.",
      "Physiology: prolonged riding at 62-68% of FTP trains fat use, depletes glycogen moderately and improves the body's ability to maintain form and efficiency over time.",
      "Execution: alternate 30-minute blocks at 62% and 68% with cadence at 85-95 rpm. Fuel every 20 minutes at 60 g of carbohydrate per hour and drink regularly. Stand briefly every 30 minutes for comfort. ERG mode helps keep pacing disciplined for the full duration.",
      "When in plan: a weekly long ride in base or build phases. Scaling: ride the whole block at 62% when fatigued, or shorten blocks to 25 minutes for about two hours.",
    ),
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
    description: paras(
      "Purpose: build the ability to ride strongly late in a long session by finishing at the top of the endurance zone.",
      "Physiology: starting conservatively saves glycogen, while the final blocks at 68-72% add aerobic stress under accumulated fatigue, which improves durability and fuel efficiency.",
      "Execution: hold each 35-minute block steadily at 85-95 rpm. The final block should feel noticeably firmer but never reach threshold effort. Keep fuelling steady throughout. ERG mode is recommended for control.",
      "When in plan: a long ride in base or early build. Scaling: cap the final block at 68% if tired, or drop to three blocks for about two hours.",
    ),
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
    description: paras(
      "Purpose: the longest endurance session in the library, for riders building toward long events or very high weekly volume.",
      "Physiology: extended time in the aerobic zone drives deep adaptations in fat metabolism, fatigue resistance and economy. Short breaks at 55% let you fuel and reset your posture.",
      "Execution: ride three blocks at 65-68% with cadence 85-95 rpm. Consume 60 g of carbohydrate per hour, drink regularly and use the breaks to stretch your back and shoulders. ERG mode keeps effort steady when concentration fades.",
      "When in plan: occasional peak-volume weekend ride. Scaling: replace the final block with 30 minutes for a 2 hour 40 minute ride, or shorten any block to cut time.",
    ),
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
