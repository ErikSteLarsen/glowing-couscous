import Link from 'next/link';
import { Ellipsis, Pencil } from 'lucide-react';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/tempobuilder/Menu';
import { iconButtonClassName } from '@/components/ui';
import { customizeWorkoutHref } from '@/lib/athlete-workouts-navigation';

export function LibraryWorkoutMenu({ slug, name }: { slug: string; name: string }) {
  return (
    <Menu>
      <MenuTrigger aria-label={`More options for ${name}`} className={`${iconButtonClassName} max-md:size-11`}>
        <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem render={<Link href={customizeWorkoutHref(slug)} prefetch={false} />}>
          <Pencil aria-hidden="true" size={16} strokeWidth={1.6} />Customize
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
