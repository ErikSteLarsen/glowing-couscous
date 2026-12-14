import type { CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool, paras } from './foundation-steps.ts';

export const recoveryWorkouts: CatalogWorkout[] = [
  {
    slug: "gentle-spin-30",
    name: "Gentle Spin",
    category: "recovery",
    level: "beginner",
    summary:
      "A 30-minute conversational spin to loosen the legs without adding fatigue.",
    description: paras(
      "Purpose: an easy half hour that moves blood through tired legs and keeps the habit alive on a rest or light day. Nothing here should feel like training.",
      "Physiology: at 50% of FTP you sit well below the first lactate turn point. Muscles get a gentle pump and capillary flow rises, which helps clear metabolic by-products while adding almost no recovery cost.",
      "Execution: keep cadence light and even, roughly 85-95 rpm, with shoulders and hands relaxed. If you are breathing hard you are going too fast. Use ERG mode if you like, but resistance should feel almost absent; freewheel-style effort is the goal.",
      "When in plan: the day after a hard session or a long ride, or as a first ride back after time off. Scaling: if 50% still feels hard, drop to 45% and keep the duration.",
    ),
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
    description: paras(
      "Purpose: promote recovery after a demanding day while giving a little more structure than a plain spin.",
      "Physiology: staying at 50-55% of FTP keeps energy demand low and fat oxidation dominant. The small step up to 55% adds gentle muscle perfusion without a meaningful training stimulus.",
      "Execution: ride the middle block only slightly firmer than the rest. Keep cadence comfortable at 85-95 rpm, sit mostly seated, and keep your breathing nasal or fully conversational. ERG mode is fine because the targets are low and steady.",
      "When in plan: after interval days or a hard weekend. Scaling: shorten the 55% block or skip it if your legs feel flat; extend the final 50% block to add time.",
    ),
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
    description: paras(
      "Purpose: recover while rehearsing smooth, quick pedalling so cadence skills do not fade on easy weeks.",
      "Physiology: the brief 105-110 rpm spins raise neuromuscular coordination demand but at only about 53% of FTP the metabolic and muscular cost stays tiny. Lower torque at high cadence is easy on the joints and muscles.",
      "Execution: ride four minutes at a comfortable 85-90 rpm, then one minute of fast, light pedalling at 105-110 rpm. Keep your hips quiet and your upper body relaxed; if you bounce, back off 5 rpm. Resistance should stay light, so ERG mode is fine as long as it follows quickly.",
      "When in plan: a recovery day mid-week or the day after intervals. Scaling: cap the spin cadence at 100 rpm if you are new to fast pedalling.",
    ),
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
    description: paras(
      "Purpose: a longer recovery option for athletes who feel better with an hour of easy movement than with a day fully off.",
      "Physiology: keeping to 50-55% of FTP maintains circulation and aerobic enzyme activity without adding glycogen depletion or muscle damage. The gentle variation helps hold attention without raising effort.",
      "Execution: stay seated, cadence 85-95 rpm, breathing fully conversational. The 55% block is the ceiling; do not let it creep higher. ERG mode works well here because it prevents the common mistake of drifting too hard.",
      "When in plan: after a race, a big training day or a long ride. Scaling: take 15 minutes off the final 50% block for a 45-minute version.",
    ),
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
    description: paras(
      "Purpose: wake up tired legs and keep leg speed ticking over on a recovery day.",
      "Physiology: short bouts of high cadence at very low load recruit fast-twitch fibres lightly and encourage quick muscle relaxation between contractions, without a meaningful metabolic cost.",
      "Execution: spin up smoothly to 100-110 rpm for each minute, then drop back to 85-90 rpm and let the heart rate settle. The power targets are tiny, so keep your eyes on cadence and smoothness. ERG mode may fight the cadence changes; use it only if it responds quickly, otherwise ride on resistance feel.",
      "When in plan: the day before a key session or as a recovery day. Scaling: reduce to three spin-ups for a 22-minute version.",
    ),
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
    description: paras(
      "Purpose: a longer recovery ride to keep volume up during a rest or deload week.",
      "Physiology: at 52-55% of FTP the load is low enough that glycogen use stays minimal and the session can be repeated across days. It trains basic aerobic habits while the body absorbs earlier training.",
      "Execution: keep both halves steady. Stay seated, relax the shoulders, and use 85-95 rpm. Take a drink every 15 minutes. ERG mode is fine; stay out of the habit of nudging the target upward.",
      "When in plan: a deload week or the day after a long ride. Scaling: split into two 30-minute sessions or drop to 50% if you are fatigued.",
    ),
    tags: ["indoor", "long", "recovery", "easy", "base"],
    items: [
      warm(5, 40, 52, undefined, [85, 95]),
      work(30, 52, "Easy and relaxed. Drink regularly.", [85, 95]),
      work(30, 55, "Still easy. Do not let it creep up.", [85, 95]),
      cool(10, 52, 40, "Soft spin to finish."),
    ],
  },
];
