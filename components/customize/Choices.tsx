import { Bike, Check, Coins, LockKeyhole, Shirt, Slash } from 'lucide-react';
import { TabsList, TabsTab } from '@ui-sdk/react/tabs';
import { getSegmentedChoiceClassName, getSwitchOptionClassName, switchTrackClassName } from '@/components/ui';
import { frontWheels, palettes, rearWheels, riderBodies, swatch, type RiderLook } from '@/lib/ride/rider-look';

export type Part = keyof RiderLook;
export const names = {
  body: 'Body', helmet: 'Helmet', jersey: 'Jersey', shorts: 'Shorts', socks: 'Socks', shoes: 'Shoes',
  frame: 'Frame', frontWheel: 'Front wheel', rearWheel: 'Rear wheel', rims: 'Rim finish', wheelLettering: 'Wheel lettering',
} satisfies Record<Part, string>;

export const parts = {
  Rider: ['body', 'helmet', 'jersey', 'shorts', 'socks', 'shoes'],
  Bike: ['rearWheel', 'frontWheel', 'frame', 'rims', 'wheelLettering'],
} as const;
export type Tab = keyof typeof parts;

export type Editor = {
  tab: Tab;
  part: Part;
  look: RiderLook;
  select: (part: Part) => void;
  choose: <P extends Part>(part: P, value: RiderLook[P]) => void;
};

export function TabBar({ tab }: { tab: Tab }) {
  return (
    <TabsList aria-label="Customize" className={`${switchTrackClassName} w-full`}>
      {(['Rider', 'Bike'] as const).map(name => {
        const Icon = name === 'Rider' ? Shirt : Bike;
        return (
          <TabsTab key={name} value={name} className={`${getSwitchOptionClassName(tab === name)} h-11 flex-1 gap-2`}>
            <Icon size={18} strokeWidth={1.6} aria-hidden />{name}
          </TabsTab>
        );
      })}
    </TabsList>
  );
}

const radio = 'absolute inset-0 size-full min-h-11 cursor-pointer appearance-none rounded-[inherit] opacity-0';
const focus = 'relative has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--brand)]';

export function Choices({ part, editor }: { part: Part; editor: Editor }) {
  const { look, choose, select } = editor;
  const label = names[part];
  const options = part === 'body' ? riderBodies : part === 'frontWheel' ? frontWheels : rearWheels;
  const palette = part === 'body' || part === 'frontWheel' || part === 'rearWheel' ? null : part;

  function input(id: RiderLook[Part], name: string) {
    return <input className={radio} type="radio" name={part} value={id} aria-label={name} aria-describedby={id === 'disc' ? 'disc-details' : undefined}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) {
          select(part);
          event.currentTarget.closest('[role=radiogroup]')?.scrollIntoView({ block: 'nearest' });
        }
      }}
      checked={look[part] === id} onClick={() => select(part)} onChange={() => choose(part, id)} />;
  }

  return (
    <div role="radiogroup" aria-label={label} className="min-w-0 scroll-mt-[43dvh] scroll-mb-24 text-sm">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-medium text-[var(--text)]">{label}</span>
        {palette && <span className="text-[13px]">{swatch(palette, look[palette]).label}</span>}
      </div>
      {part === 'wheelLettering' && look.rearWheel === 'standard' && look.frontWheel === 'standard' && (
        <p className="mb-1 text-[13px]">Lettering appears on deep section wheels.</p>
      )}
      {palette ? (
        <div className="-mx-1 flex flex-wrap">
          {palettes[palette].map(({ id, label, hex }) => {
            const active = look[palette] === id;
            return (
              <label key={id} title={label} className={`${focus} group grid size-11 place-items-center rounded-full`}>
                {input(id, label)}
                <span aria-hidden className={`grid size-8 place-items-center rounded-full border border-[var(--text-muted)] ring-offset-2 ring-offset-[var(--background)] group-hover:ring-1 ${active ? 'ring-2 ring-[var(--brand)]' : ''}`}
                  style={{ backgroundColor: hex }}>
                  {id === 'none' ? <Slash size={14} color="white" /> : active && (
                    <Check size={17} strokeWidth={3} color={['white', 'silver', 'sky', 'gray'].includes(id) ? 'black' : 'white'} />
                  )}
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map(option => {
            const selected = look[part] === option.id;
            if ('price' in option) {
              const cost = option.price.toLocaleString('en-US') + ' coins';
              return (
                <label key={option.id} className={`${focus} ${getSegmentedChoiceClassName(selected)} basis-full! flex-col items-stretch! gap-1 text-left`}>
                  {input(option.id, `Preview disc wheel, locked, ${cost}`)}
                  <span className="flex flex-wrap items-center gap-x-2 text-[var(--text)]">
                    {selected ? 'Disc wheel preview' : 'Preview disc wheel'}
                    <span className="inline-flex items-center gap-1 text-xs"><LockKeyhole size={14} aria-hidden />Locked</span>
                    <span className="data ml-auto inline-flex items-center gap-1 text-[13px]"><Coins size={16} aria-hidden />{cost}</span>
                  </span>
                  <span id="disc-details" className="text-[13px] font-normal text-[var(--text-secondary)]">You’ll be able to earn coins by completing workouts. This isn’t available yet.</span>
                </label>
              );
            }
            return (
              <label key={option.id} className={`${focus} ${getSegmentedChoiceClassName(selected)} min-h-11! gap-1.5`}>
                {input(option.id, option.label)}
                {selected && <Check size={16} aria-hidden />}{option.label}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
