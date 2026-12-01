import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { WorkoutProfileExplorer } from '@/components/WorkoutProfile';
import { Badge, PageShell, StatTile, Surface, TopBar, sectionHeadingClassName } from '@/components/ui';
import type { BackTarget } from '@/lib/app-navigation';
import { formatMeters } from '@/lib/format-distance';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import type { WorkoutProfileModel } from '@/lib/workout-profile';

/** One row of the block list: a single block, drawn with its colour, duration and target. */
export type WorkoutDetailBlock = {
  label: string;
  note: string | null;
  durationSec: number;
  /** Swim distance; the duration is then an estimate. */
  distanceM?: number | null;
  target: string | null;
  unit: string | null;
  color: string;
  /** A main effort (see `isKeyEffort`): drawn larger, with its %FTP. */
  key?: boolean;
  /** The power target in % of FTP, when it has one. */
  pct?: { low: number; high: number } | null;
};
/** A single block, or a repeat of blocks done `repeat` times in a row. */
export type WorkoutDetailItem = { repeat: number | null; blocks: WorkoutDetailBlock[] };

/**
 * The one workout detail layout, for public library workouts and your saved
 * workouts alike: header, badges and actions, the intensity profile, the
 * headline numbers, the block list beside time in zone, then the notes.
 * Callers only map their data into it.
 */
export function WorkoutDetail({
  back, title, description, badges, durationSec, actions,
  profile, profileNote, profileLabel, ftpWatts,
  about, items, itemsSummary, stats, zoneSec, usedIn,
}: {
  back: BackTarget;
  title: string;
  description?: string | null;
  badges: { label: string; tone?: 'brand' }[];
  durationSec: number;
  actions: ReactNode;
  profile: WorkoutProfileModel;
  profileNote: ReactNode;
  profileLabel: string;
  ftpWatts: number | null;
  about: { heading: string; paragraphs: string[] } | null;
  items: WorkoutDetailItem[];
  itemsSummary: string;
  stats: { label: string; value: string; unit?: string }[];
  zoneSec: readonly number[];
  /** Built-in training plans that offer this workout. */
  usedIn?: { label: string; href: string }[];
}) {
  return (
    <PageShell size="wide">
      <TopBar back={back} title={title} description={description ?? undefined} />

      <div className="-mt-2 flex flex-wrap items-center gap-2">
        {badges.map((badge) => <Badge key={badge.label} tone={badge.tone}>{badge.label}</Badge>)}
        <span className="data text-[13px] text-[var(--text-secondary)]">{formatDuration(durationSec)}</span>
      </div>

      {actions}

      {profile.steps.length ? (
        <Surface className="[--profile-gap:var(--surface)] pb-4">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={sectionHeadingClassName}>Intensity</h2>
            <p className="text-[12px] text-[var(--text-muted)]">{profileNote}</p>
          </div>
          <WorkoutProfileExplorer model={profile} ftpWatts={ftpWatts} label={profileLabel} />
        </Surface>
      ) : null}

      <section aria-labelledby="workout-details" className="min-w-0">
        <h2 id="workout-details" className="sr-only">Workout details</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
          {stats.map((stat) => <StatTile key={stat.label} label={stat.label} value={stat.value} unit={stat.unit} />)}
        </div>
      </section>

      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:gap-10">
        <section aria-labelledby="workout-blocks" className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="workout-blocks" className={sectionHeadingClassName}>Blocks</h2>
            <p className="data text-[12px] text-[var(--text-muted)]">{itemsSummary}</p>
          </div>
          <ol className="mt-3 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {items.map((item, itemIndex) => item.repeat ? (
              <li key={itemIndex} className="py-2">
                <p className="data py-1.5 text-[13px] font-medium text-[var(--text)]">{item.repeat} ×<span className="ml-2 font-normal text-[var(--text-muted)]">{repeatTotal(item.repeat, item.blocks)}</span></p>
                <ol className="ml-0.5 border-l border-[var(--border-strong)] pl-3">
                  {item.blocks.map((block, blockIndex) => <BlockRow key={blockIndex} block={block} />)}
                </ol>
              </li>
            ) : item.blocks.map((block, blockIndex) => <BlockRow key={`${itemIndex}-${blockIndex}`} block={block} />))}
          </ol>
          {usedIn?.length ? (
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--text-muted)]">
              Used in plans:{' '}
              {usedIn.map((plan, index) => (
                <Fragment key={plan.label}>
                  {index ? ', ' : null}
                  <Link href={plan.href} className="rounded-sm text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]">{plan.label}</Link>
                </Fragment>
              ))}
            </p>
          ) : null}
        </section>

        <section aria-labelledby="workout-zones" className="min-w-0">
          <h2 id="workout-zones" className={sectionHeadingClassName}>Time in zone</h2>
          <ul className="mt-3 space-y-2.5">
            {zoneSec.map((seconds, index) => {
              const zone = getTempoZoneMeta(index + 1);
              const share = durationSec ? seconds / durationSec : 0;
              return (
                <li key={zone.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-3 text-[13px]">
                  <span className="text-[var(--text-secondary)]"><span className="data text-[var(--text)]">{zone.label}</span> {zone.name}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-[var(--raised)]" aria-hidden="true">
                    <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, backgroundColor: `var(--color-zone-${index + 1})` }} />
                  </span>
                  <span className="data text-right text-[var(--text-secondary)]">{seconds ? formatDuration(seconds) : '—'}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {about && about.paragraphs.length ? (
        <section aria-labelledby="workout-about" className="min-w-0">
          <h2 id="workout-about" className={sectionHeadingClassName}>{about.heading}</h2>
          <div className="mt-3 max-w-[68ch] space-y-3 text-[14px] leading-relaxed text-[var(--text-secondary)]">
            {about.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
        </section>
      ) : null}
    </PageShell>
  );
}

/** "Watts based on your FTP of 250 W", or how to get watts when no FTP is set. */
export function FtpProfileNote({ ftpWatts }: { ftpWatts: number | null }) {
  return ftpWatts
    ? <>Watts based on your FTP of <span className="data text-[var(--text-secondary)]">{ftpWatts}&nbsp;W</span></>
    : <>Targets in % of FTP. <Link href="/athlete/profile" className="text-[var(--brand)] underline-offset-4 hover:underline">Add your FTP</Link> to see watts.</>;
}

/** "50m in total", or for swim sets the distance first: "2,000 m, est. 50m in total". */
function repeatTotal(repeat: number, blocks: WorkoutDetailBlock[]) {
  const duration = formatDuration(blocks.reduce((sum, block) => sum + block.durationSec, 0) * repeat);
  const meters = blocks.reduce((sum, block) => sum + (block.distanceM ?? 0), 0) * repeat;
  return meters ? `${formatMeters(meters)}, est.\u00A0${duration} in total` : `${duration} in total`;
}

/** Scale of the FTP gauge under a key effort: FTP sits at 80% of the track. */
const GAUGE_MAX_PCT = 125;

function BlockRow({ block }: { block: WorkoutDetailBlock }) {
  const key = Boolean(block.key);
  const duration = block.distanceM
    ? <>{formatMeters(block.distanceM)}<span className="ml-2 text-[var(--text-muted)]">est. {formatDurationExact(block.durationSec)}</span></>
    : formatDurationExact(block.durationSec);
  // The target already reads in % FTP when no FTP is set, so the %FTP line would repeat it.
  const pctLine = key && block.pct && block.unit !== '% FTP'
    ? `${block.pct.low === block.pct.high ? Math.round(block.pct.low) : `${Math.round(block.pct.low)}–${Math.round(block.pct.high)}`}% FTP`
    : null;
  return (
    <li className={`grid grid-cols-[0.375rem_minmax(0,1fr)_auto_auto] items-center gap-x-3.5 gap-y-1 sm:gap-x-5 ${key ? 'py-3.5' : 'py-2.5'}`}>
      <span aria-hidden="true" className={`row-span-2 w-1.5 self-start rounded-full ${key ? 'mt-0.5 h-9' : 'mt-1 h-3.5'}`} style={{ background: block.color }} />
      <span className={key ? 'text-[15px] font-medium text-[var(--text)]' : 'text-[13px] text-[var(--text-secondary)]'}>{block.label}</span>
      <span className={`data whitespace-nowrap text-right ${key ? 'text-[16px] font-medium text-[var(--text)]' : 'text-[13px] text-[var(--text-secondary)]'}`}>{duration}</span>
      <span className={`data row-span-2 min-w-[4.5rem] self-start whitespace-nowrap text-right sm:min-w-[6rem] ${key ? 'text-[20px] font-semibold leading-tight tracking-[-0.01em] text-[var(--text)]' : 'text-[13px] text-[var(--text-secondary)]'}`}>
        {block.target ?? '—'}{block.unit ? <span className="ml-1 text-[11px] font-normal tracking-normal text-[var(--text-muted)]">{block.unit}</span> : null}
        {pctLine ? <span className="block text-[12px] font-medium tracking-normal text-[var(--text-secondary)]">{pctLine}</span> : null}
      </span>
      {block.note ? <span className="col-span-2 col-start-2 min-w-0 text-[12px] text-[var(--text-muted)]">{block.note}</span> : null}
      {key && block.pct ? (
        <span aria-hidden="true" className="relative col-span-3 col-start-2 mt-1.5 h-1.5 rounded-full bg-[var(--raised)]">
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(block.pct.high / GAUGE_MAX_PCT, 1) * 100}%`, background: block.color }} />
          <span className="absolute -inset-y-1 w-px bg-[var(--text)]" style={{ left: `${(100 / GAUGE_MAX_PCT) * 100}%` }} />
        </span>
      ) : null}
    </li>
  );
}
