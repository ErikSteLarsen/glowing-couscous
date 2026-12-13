import Link from 'next/link';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { buttonFocusClassName } from '@/components/ui';

export function WorkspaceBrand() {
  return (
    <Link href="/athlete" aria-label="TempoBuilder, Ride" className={`app-brand ${buttonFocusClassName}`}>
      <BrandMark />
      <BrandName />
    </Link>
  );
}
