'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { dangerTextClassName, formSelectClassName } from '@/components/ui';

const options = [
  { value: 'NEW', label: 'New' },
  { value: 'TRIAGED', label: 'Triaged' },
  { value: 'RESOLVED', label: 'Resolved' },
] as const;

export function FeedbackStatusControl({ id, status }: { id: number; status: (typeof options)[number]['value'] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function change(next: string) {
    setPending(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/feedback/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      setError('Couldn’t update. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shrink-0">
      <label htmlFor={`feedback-status-${id}`} className="sr-only">Status</label>
      <select
        id={`feedback-status-${id}`}
        value={status}
        disabled={pending}
        onChange={(event) => change(event.target.value)}
        className={`${formSelectClassName} min-h-9 w-36 max-md:min-h-11`}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {error ? <p role="alert" className={`${dangerTextClassName} mt-1 text-xs`}>{error}</p> : null}
    </div>
  );
}
