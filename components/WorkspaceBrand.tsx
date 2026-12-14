import Link from 'next/link';
import { LinkProgress } from '@/components/LinkProgress';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { buttonFocusClassName } from '@/components/ui';

export function WorkspaceBrand() {
  return (
    <Link href="/athlete" aria-label="TempoBuilder, Ride" className={`app-brand relative ${buttonFocusClassName}`}>
      <BrandMark />
      <BrandName />
      <LinkProgress />
    </Link>
  );
}
