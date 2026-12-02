import Link from 'next/link';
import { CalendarPlus, Ellipsis, Pencil } from 'lucide-react';
import { ReturnHereLink } from '@/components/ReturnHereLink';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/tempobuilder/Menu';
import { iconButtonClassName } from '@/components/ui';
import { withBackOrigin } from '@/lib/app-navigation';
import { customizeWorkoutHref } from '@/lib/athlete-workouts-navigation';
import type { CatalogSport } from '@/lib/workout-catalog/types';

export function catalogScheduleHref(slug: string) {
  return withBackOrigin(`/athlete/library/${encodeURIComponent(slug)}/schedule`, 'library');
}

export function LibraryWorkoutMenu({ slug, sport, name, showSchedule = false }: { slug: string; sport: CatalogSport; name: string; showSchedule?: boolean }) {
  return (
    <Menu>
      <MenuTrigger aria-label={`More options for ${name}`} className={`${iconButtonClassName} max-md:size-11`}>
        <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem render={<Link href={customizeWorkoutHref(slug, sport)} prefetch={false} />}>
          <Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Customize
        </MenuItem>
        {showSchedule ? (
          <MenuItem render={<ReturnHereLink href={catalogScheduleHref(slug)} prefetch={false} />}>
            <CalendarPlus aria-hidden="true" size={16} strokeWidth={1.6} />Add to Calendar
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
