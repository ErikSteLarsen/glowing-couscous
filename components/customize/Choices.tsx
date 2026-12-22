import { Bike, Check, Shirt, Slash } from 'lucide-react';
import { TabsList, TabsTab } from '@ui-sdk/react/tabs';
import { getSegmentedChoiceClassName, getSwitchOptionClassName, switchTrackClassName } from '@/components/ui';
import { frontWheels, hairstyles, isLocked, palettes, rearWheels, riderBodies, swatch, type RiderLook } from '@/lib/ride/rider-look';

export type Part = keyof RiderLook;
export const names = {
  body: 'Body', hair: 'Hair', helmet: 'Helmet', jersey: 'Jersey', sleeveStripe: 'Sleeve stripe', shorts: 'Shorts', socks: 'Socks', shoes: 'Shoes',
  frame: 'Frame', frontWheel: 'Front wheel', rearWheel: 'Rear wheel', rims: 'Rim finish', wheelLettering: 'Wheel lettering',
} satisfies Record<Part, string>;

/** Parts that belong together share one section. */
export const parts = {
  Rider: [['body', 'hair'], ['helmet'], ['jersey', 'sleeveStripe'], ['shorts'], ['socks'], ['shoes']],
  Bike: [['rearWheel'], ['frontWheel'], ['frame'], ['rims'], ['wheelLettering']],
} as const;
export type Tab = keyof typeof parts;

const plainOptions = { body: riderBodies, hair: hairstyles, frontWheel: frontWheels, rearWheel: rearWheels };

function isPlain(part: Part): part is keyof typeof plainOptions {
  return part in plainOptions;
}

export type Editor = {
  tab: Tab;
  look: RiderLook;
  focus: (part: Part) => void;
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

const radio = 'absolute inset-0 size-full min-h-11 cursor-pointer appearance-none rounded-[inherit] opacity-0 disabled:cursor-not-allowed';
const focus = 'relative has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--brand)]';

export function Choices({ part, editor }: { part: Part; editor: Editor }) {
  const { look, choose } = editor;
  const label = names[part];
  const options = isPlain(part) ? plainOptions[part] : [];
  const palette = isPlain(part) ? null : part;

  function input(id: RiderLook[Part], name: string) {
    return <input className={radio} type="radio" name={part} value={id} aria-label={name} disabled={isLocked(part, id)}
      onFocus={event => {
        if (event.currentTarget.matches(':focus-visible')) {
          editor.focus(part);
          event.currentTarget.closest('[role=radiogroup]')?.scrollIntoView({ block: 'nearest' });
        }
      }}
      checked={look[part] === id} onClick={() => editor.focus(part)} onChange={() => choose(part, id)} />;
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
            const locked = isLocked(palette, id);
            return (
              <label key={id} title={label} className={`${focus} group grid size-11 place-items-center rounded-full`}>
                {input(id, label)}
                <span aria-hidden className={`grid size-8 place-items-center rounded-full border border-[var(--text-muted)] ring-offset-2 ring-offset-[var(--background)] ${locked ? 'opacity-40' : 'group-hover:ring-1'} ${active ? 'ring-2 ring-[var(--brand)]' : ''}`}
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
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          {options.map(option => {
            const selected = look[part] === option.id;
            return (
              <label key={option.id} className={`${focus} ${getSegmentedChoiceClassName(selected)} min-h-11! gap-1.5 whitespace-nowrap px-2!`}>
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
