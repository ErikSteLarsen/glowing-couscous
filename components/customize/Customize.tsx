'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { Tabs } from '@ui-sdk/react/tabs';
import { LockKeyhole, RotateCcw } from 'lucide-react';
import { DraftRecoveryNotice } from '@/components/DraftRecoveryNotice';
import { useDraftRecovery } from '@/components/useDraftRecovery';
import { beforeMenuSignOut, type MenuSignOut } from '@/components/SignOutButton';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';
import { dangerTextClassName, ghostButtonClassName, pageHeadingClassName, PageShell, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { defaultLook, isAvailableLook, type RiderLook } from '@/lib/ride/rider-look';
import type { Editor, Part, Tab } from './Choices';
import { PanelLayout } from './PanelLayout';
import { StageLayout } from './StageLayout';
import { Preview } from './Preview';

function sameLook(a: RiderLook, b: RiderLook) {
  return (Object.keys(a) as Part[]).every(key => a[key] === b[key]);
}

type HistoryNavigation = EventTarget & { traverseTo: (key: string) => void };

function historyNavigation() {
  return typeof window === 'undefined' ? undefined : (window as Window & { navigation?: HistoryNavigation }).navigation;
}

export function Customize({ userId, initial, stage }: { userId: number; initial: RiderLook; stage: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [disc, setDisc] = useState(false);
  const [tab, setTab] = useState<Tab>('Rider');
  const [part, setPart] = useState<Part>('jersey');
  const [focus, setFocus] = useState<Part>('body');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<{ action: 'reset' | 'leave'; run: () => void }>();
  const dirty = !sameLook(saved, draft);

  // Without cancelable browser traversal, Back can unmount the editor without warning.
  const navigation = historyNavigation();
  const baseline = JSON.stringify(saved);
  const recovery = useDraftRecovery({
    userId: navigation ? null : userId, surface: 'look', resource: 'customize',
    baseline, payload: JSON.stringify(draft), dirty, guardNavigation: false,
    isRedundant: record => record.payload === baseline,
  });
  const { discard, status } = recovery;
  useEffect(() => {
    if (!dirty && status === 'kept') discard();
  }, [dirty, status, discard]);

  // Keep navigation requests pending until the save settles, including edits made during the request.
  const guardLeave = dirty || saving;
  useEffect(() => {
    if (!guardLeave && confirm?.action === 'leave') confirm.run();
  }, [guardLeave, confirm]);

  useEffect(() => {
    if (!guardLeave) return;
    function guard(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return;
      event.preventDefault();
      event.stopPropagation();
      leave(() => window.location.assign(link.href));
    }
    function allowLeave() {
      remove();
      if (!navigation) discard();
    }
    function leave(run: () => void) {
      setConfirm({ action: 'leave', run: () => { setConfirm(undefined); allowLeave(); run(); } });
    }
    function signOut(event: Event) {
      event.preventDefault();
      const resume = (event as CustomEvent<MenuSignOut>).detail;
      setConfirm({ action: 'leave', run: async () => {
        setConfirm(undefined);
        const message = await resume(allowLeave);
        if (message) setError(message);
      } });
    }
    function traverse(event: Event) {
      const { navigationType, destination } = event as Event & {
        navigationType: string; destination: { key: string; sameDocument: boolean };
      };
      if (!event.cancelable || navigationType !== 'traverse' || !destination.sameDocument) return;
      event.preventDefault();
      leave(() => navigation?.traverseTo(destination.key));
    }
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }
    function remove() {
      navigation?.removeEventListener('navigate', traverse);
      document.removeEventListener('click', guard, true);
      window.removeEventListener(beforeMenuSignOut, signOut);
      window.removeEventListener('beforeunload', warn);
    }
    navigation?.addEventListener('navigate', traverse);
    document.addEventListener('click', guard, true);
    window.addEventListener(beforeMenuSignOut, signOut);
    window.addEventListener('beforeunload', warn);
    return remove;
  }, [guardLeave, navigation, discard]);

  function select(next: Part) {
    setPart(next);
    setFocus(next);
    if (next !== 'rearWheel') setDisc(false);
  }

  const look = useMemo<RiderLook>(() => disc ? { ...draft, rearWheel: 'disc' } : draft, [draft, disc]);
  const editor: Editor = {
    tab, part, select,
    look,
    choose(key, value) {
      if (value === 'disc') {
        setDisc(true);
        return;
      }
      setDisc(false);
      setDraft({ ...draft, [key]: value });
      setError('');
    },
  };

  async function save() {
    if (saving || disc || !dirty || !isAvailableLook(draft)) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/account/rider-look', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, look: draft }),
      });
      if (response.status === 409) setError('Your account changed. Reload the page before saving.');
      else if (!response.ok || !(await response.json()).ok) setError('Could not save your changes. Try again.');
      else {
        setSaved(draft);
        router.refresh();
      }
    } catch {
      setError('Could not reach TempoBuilder. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    setConfirm(undefined);
    setDraft(defaultLook);
    setDisc(false);
    setError('');
    setFocus('body');
  }

  let saveState = 'Saved';
  if (saving) saveState = 'Saving…';
  else if (disc) saveState = 'Preview only';
  else if (dirty) saveState = 'Unsaved changes';

  const Layout = process.env.NODE_ENV === 'development' && stage ? StageLayout : PanelLayout;
  const preview = (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]">
      <Preview look={editor.look} focus={focus} showAll={() => setFocus('body')} />
      {disc && (
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[var(--border)] px-3 py-1 text-sm text-[var(--text)]">
          <span role="status" className="inline-flex items-center gap-2"><LockKeyhole size={16} aria-hidden />Disc wheel preview</span>
          <button className={`${secondaryButtonClassName} min-h-11!`} onClick={() => {
            setDisc(false);
            document.querySelector<HTMLInputElement>(`input[name="rearWheel"][value="${draft.rearWheel}"]`)?.focus({ preventScroll: true });
          }}>End preview</button>
        </div>
      )}
    </div>
  );

  return (
    <PageShell size="wide" className="py-4! md:py-7!">
      <div className="grid min-w-0 grid-cols-1 items-center gap-y-4 md:grid-cols-[auto_1fr] md:gap-6">
        <h1 className={pageHeadingClassName}>Customize rider and bike</h1>
        {(recovery.candidates.length > 0 || status === 'unavailable') && (
          <div className="md:col-span-2">
            <DraftRecoveryNotice candidates={recovery.candidates} status={status} disabled={guardLeave}
              onDiscard={discard} onRestore={record => {
                try {
                  const restored: unknown = JSON.parse(record.payload);
                  if (!isAvailableLook(restored)) throw new Error();
                  recovery.restored(record);
                  setDraft(restored);
                  setDisc(false);
                  setError('');
                } catch {
                  setError('Could not restore your changes. Discard them and try again.');
                }
              }} />
          </div>
        )}
        <Tabs<Tab> value={tab} className="min-w-0 md:col-span-2" onValueChange={next => {
          if (!next) return;
          setTab(next);
          setPart(next === 'Rider' ? 'jersey' : 'rearWheel');
          setFocus('body');
          setDisc(false);
        }}>
          <Layout editor={editor} preview={preview} />
        </Tabs>
        <div className="sticky bottom-0 z-20 -mx-2 flex px-2 md:mx-0 md:px-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--background)] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:col-start-2 md:row-start-1 md:justify-end md:border-0 md:py-0">
          <button type="button" className={`${ghostButtonClassName('default')} min-h-11!`} disabled={saving || (!disc && sameLook(defaultLook, draft))}
            onClick={() => dirty ? setConfirm({ action: 'reset', run: reset }) : reset()}>
            <RotateCcw size={16} aria-hidden />Reset to default
          </button>
          <span role="status" className={error ? `basis-full order-first md:order-last md:text-right ${dangerTextClassName}` : 'text-[13px] md:mx-3'}>
            {error || saveState}
          </span>
          <button className={`${primaryButtonClassName} min-h-11! md:min-w-24`} disabled={!dirty || saving || disc} onClick={save}>Save</button>
        </div>
      </div>
      {confirm && dirty && !saving && (
        <AlertDialog open onOpenChange={open => { if (!open) setConfirm(undefined); }}>
          <ConfirmationDialogContent title={confirm.action === 'reset' ? 'Reset to default?' : 'Discard unsaved changes?'}
            description="You’ll lose the changes you haven’t saved to your rider and bike."
            cancelLabel="Keep editing" confirmLabel={confirm.action === 'reset' ? 'Reset to default' : 'Discard and leave'}
            onConfirm={confirm.run} />
        </AlertDialog>
      )}
    </PageShell>
  );
}
