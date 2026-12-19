import { notFound } from 'next/navigation';
import Preview from './Preview';

export default async function NordicPassPrototype({ searchParams }: { searchParams: Promise<{ variant?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const { variant } = await searchParams;
  return <Preview camera={variant === '2' ? 1 : variant === '3' ? 2 : 0} />;
}
