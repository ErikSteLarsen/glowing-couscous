import type { CatalogStep, CatalogWorkout } from '../types.ts';
import { warm, work, easy, cool, paras } from './foundation-steps.ts';

/** Seven-step cadence pyramid at a fixed power. */
function pyramid(minutesPerStep: number, pct: number): CatalogStep[] {
  return [80, 90, 100, 110, 100, 90, 80].map((rpm) =>
    work(
      minutesPerStep,
      pct,
      `${rpm} rpm. Stay smooth, no bouncing in the saddle.`,
      [rpm - 3, rpm + 3],
    ),
  );
}

export const cadenceSkillsWorkouts: CatalogWorkout[] = [
  {
    slug: "quick-spin-up-primer-20",
    name: "Quick Spin-Up Primer",
    category: "cadence-skills",
    level: "beginner",
    summary:
      "A 20-minute introduction to fast, smooth pedalling with four one-minute spin-ups.",
    description: paras(
      "Purpose: learn to spin quickly and smoothly without bouncing, in a short session.",
      "Physiology: high cadence at light load trains neuromuscular coordination and lowers torque demand per pedal stroke, which can reduce muscular fatigue on longer rides.",
      "Execution: raise cadence gradually to 100-110 rpm and hold it for one minute while keeping hips still. Cue yourself to pedal circles, scraping mud off your shoe at the bottom. Recover at 85-90 rpm. If you bounce, reduce cadence by 5-10 rpm. Use ERG at low power or ride on resistance feel.",
      "When in plan: any easy day, or as a warm-up add-on to other sessions. Scaling: repeat the set twice for a 35-minute session.",
    ),
    tags: ["indoor", "short", "cadence", "skills", "beginner-friendly"],
    items: [
      warm(5, 45, 60, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(1, 60, "Spin quickly and smoothly. Quiet hips.", [100, 110]),
          easy(2, 50, "Recover. Normal cadence.", [85, 90]),
        ],
      },
      cool(3, 52, 40),
    ],
  },
  {
    slug: "high-cadence-spin-ups-45",
    name: "High-Cadence Spin-Ups",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Six one-minute spin-ups at 105-115 rpm with a steady aerobic finish.",
    description: paras(
      "Purpose: improve leg speed, smoothness and efficiency at high cadence.",
      "Physiology: spinning at 100-115 rpm lowers the force per stroke while raising neural drive. Over time this improves coordination and your ability to ride efficiently at higher cadences.",
      "Execution: raise cadence over ten seconds to 105-115 rpm, hold for the minute with a quiet upper body, then settle at 85-90 rpm for three minutes. Finish with six minutes of steady riding at 65% and 95-100 rpm. Resistance should be low, so slope or resistance mode may suit this better than ERG.",
      "When in plan: once or twice a week in base, ideally before endurance rides. Scaling: reduce to four spin-ups or lower top cadence by 5 rpm.",
    ),
    tags: ["indoor", "cadence", "skills", "base"],
    items: [
      warm(10, 45, 62, undefined, [85, 90]),
      {
        repeat: 6,
        steps: [
          work(1, 62, "Spin up. Light and fast. No bouncing.", [105, 115]),
          easy(3, 55, "Settle at your normal cadence.", [85, 90]),
        ],
      },
      work(6, 65, "Steady and smooth at a slightly higher cadence.", [95, 100]),
      cool(5, 55, 40),
    ],
  },
  {
    slug: "one-leg-at-a-time-smoothness-45",
    name: "One Leg at a Time Smoothness",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Left-leg and right-leg focus intervals to smooth the pedal stroke across the whole circle.",
    description: paras(
      "Purpose: remove dead spots in the pedal stroke by thinking about each leg separately.",
      "Physiology: attending to the top and bottom of the stroke improves intermuscular coordination and the timing of muscle activation, which can improve efficiency and reduce fatigue.",
      "Execution: the app cannot enforce single-leg pedalling, so use these cues. During the left focus minute, imagine only the left leg is driving: push over the top, scrape the bottom, pull through the back and lift gently. Keep the right foot relaxed on the pedal but unloaded as far as is comfortable. Repeat for the right. Keep the load light; ERG mode is fine at this low power.",
      "When in plan: any easy or base day. Scaling: add a second set for a longer session or reduce to three rounds.",
    ),
    tags: ["indoor", "cadence", "skills", "single-leg", "drill"],
    items: [
      warm(10, 45, 60, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(
            1,
            50,
            "Left leg focus. Push over the top, scrape through the bottom, pull through the back.",
            [70, 80],
          ),
          easy(1, 50, "Both legs. Smooth circles.", [85, 90]),
          work(
            1,
            50,
            "Right leg focus. Same cues. Keep the left foot relaxed.",
            [70, 80],
          ),
          easy(2, 55, "Both legs. Notice any change in feel.", [85, 90]),
        ],
      },
      work(10, 60, "Smooth full circles with both legs.", [90, 95]),
      cool(5, 52, 40),
    ],
  },
  {
    slug: "cadence-ladder-endurance-90",
    name: "Cadence Ladder Endurance",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "A 90-minute endurance ride that steps cadence from 80 up to 105 rpm in each 15-minute cycle.",
    description: paras(
      "Purpose: build comfort across a wide range of cadences within normal endurance riding.",
      "Physiology: constant 66% power with changing cadence alters the balance between muscular force and cardiovascular effort. Lower cadence raises force per stroke; higher cadence raises heart rate and neural demand.",
      "Execution: hold 66% throughout. Each cycle is six minutes at 80-85 rpm, five at 90-95 and four at 100-105. Stay smooth at the top rung and avoid bouncing. ERG mode works because power is constant while you change gears or pedal speed.",
      "When in plan: base phase, once a week. Scaling: drop to three cycles for 75 minutes or widen the cadence range by 5 rpm on each side for more challenge.",
    ),
    tags: ["indoor", "cadence", "skills", "base", "endurance", "long"],
    items: [
      warm(15, 45, 62, undefined, [85, 90]),
      {
        repeat: 4,
        steps: [
          work(6, 66, "Lower rung: 80-85 rpm. Smooth and strong.", [80, 85]),
          work(5, 66, "Middle rung: 90-95 rpm.", [90, 95]),
          work(4, 66, "Upper rung: 100-105 rpm. Quiet hips.", [100, 105]),
        ],
      },
      cool(15, 60, 45),
    ],
  },
  {
    slug: "cadence-pyramid-60",
    name: "Cadence Pyramid",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "Two seven-step pyramids that climb from 80 to 110 rpm and back down at steady power.",
    description: paras(
      "Purpose: expand your comfortable cadence range and practise controlled changes at constant power.",
      "Physiology: holding power constant while cadence changes shifts the muscular force requirement and heart rate response, training both neuromuscular coordination and cardiovascular efficiency.",
      "Execution: each step lasts three minutes. Use 66% for the first pyramid and 70% for the second. Move to the next cadence by changing gear if you can, keeping the effort steady. At the top, 110 rpm, stay smooth and relaxed. ERG mode works well; resistance may need to change as cadence changes.",
      "When in plan: base or build, once a week. Scaling: run a single pyramid for about 40 minutes or reduce the peak to 105 rpm.",
    ),
    tags: ["indoor", "cadence", "skills", "pyramid", "base"],
    items: [
      warm(8, 45, 65, undefined, [85, 90]),
      ...pyramid(3, 66),
      easy(5, 55, "Easy. Breathe and reset.", [85, 90]),
      ...pyramid(3, 70),
      cool(5, 55, 40),
    ],
  },
  {
    slug: "torque-and-spin-60",
    name: "Torque and Spin",
    category: "cadence-skills",
    level: "advanced",
    summary:
      "Four six-minute seated low-cadence efforts at 76% followed by spin-out recoveries at 110 rpm.",
    description: paras(
      "Purpose: build force and smoothness at low cadence, then clear the legs with fast pedalling.",
      "Physiology: pedalling at 60-70 rpm at 76% of FTP raises muscular force per stroke, recruiting more muscle fibres, and the high-cadence recovery encourages quick relaxation and fluid circulation.",
      "Execution: stay seated for the low-cadence blocks, keep a stable core, and avoid pulling on the bars. Choose a gear that gets you to 60-70 rpm at the target power. Spin out at 105-115 rpm in the recovery. Stop the block if you feel knee pain. Use ERG mode with caution as low cadence can trigger power spikes; resistance mode may be smoother.",
      "When in plan: build or strength phases, once a week at most. Scaling: shorten blocks to four minutes or use 70-75 rpm if your knees are sensitive.",
    ),
    tags: ["indoor", "cadence", "skills", "low-cadence", "strength"],
    items: [
      warm(15, 45, 65, undefined, [85, 95]),
      {
        repeat: 4,
        steps: [
          work(6, 76, "Low cadence, seated. Strong, smooth torque.", [60, 70]),
          easy(3, 55, "Spin out light and fast.", [105, 115]),
        ],
      },
      cool(9, 55, 40),
    ],
  },
  {
    slug: "race-day-openers-30",
    name: "Race-Day Openers",
    category: "cadence-skills",
    level: "intermediate",
    summary:
      "A short activation session with brief hard efforts to prime the legs before a race or key event.",
    description: paras(
      "Purpose: wake up the body the day before or the morning of a race without adding fatigue.",
      "Physiology: short efforts at high power briefly raise heart rate, muscle recruitment and neural drive, creating a primed state. Long recoveries mean there is little accumulated fatigue.",
      "Execution: ride the opening tempo easily, then three 30-second spin-up sprints at 120% with fast cadence, then two one-minute efforts at 105%. Recover fully between. Stay seated, relaxed and in control; these should leave you feeling sharp, not tired. ERG mode may lag on short efforts, so use slope or resistance mode if needed.",
      "When in plan: the day before a race or about an hour before the start. Scaling: reduce to two sprints and one longer effort if you feel tired.",
    ),
    tags: ["indoor", "short", "openers", "race-prep", "activation"],
    items: [
      warm(8, 45, 68, undefined, [85, 95]),
      work(2, 80, "Easy tempo to open the legs.", [90, 95]),
      easy(2, 50, "Easy spin.", [85, 90]),
      {
        repeat: 3,
        steps: [
          work(
            0.5,
            120,
            "Spin it up fast. Seated, relaxed shoulders.",
            [105, 115],
          ),
          easy(2.5, 50, "Full recovery.", [85, 90]),
        ],
      },
      {
        repeat: 2,
        steps: [
          work(1, 105, "Firm and controlled. Race-effort smooth.", [90, 100]),
          easy(2, 50, "Full recovery.", [85, 90]),
        ],
      },
      cool(3, 50, 40, "Easy spin. You are ready."),
    ],
  },
];
