'use client';

import { AlertDialog } from '@ui-sdk/react/alert-dialog';
import { ConfirmationDialogContent } from '@/components/tempobuilder/ConfirmationDialogContent';

import { useEffect, useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ChevronDown } from 'lucide-react';
import {
  buttonFocusClassName,
  dangerTextClassName,
  formFieldClassName,
  formLabelClassName,
  primaryButtonClassName,
  successTextClassName,
  Surface,
} from '@/components/ui';
import { validatePerformanceProfile, type PerformanceProfile } from '@/lib/performance-profile';
import { calculateOlympiatoppenHeartRateZones, OLYMPIATOPPEN_HEART_RATE_PERCENT_BANDS } from '@/lib/profile-training-zones';
import type { TempoZone } from '@/lib/tempo-blocks';
import { useDraftRecovery } from '@/components/useDraftRecovery';
import { DraftLeaveConfirmation, DraftRecoveryNotice } from '@/components/DraftRecoveryNotice';
import type { RecoveryDraft } from '@/lib/draft-recovery';
import { parseProfileRecovery } from '@/lib/profile-recovery';

type Account = {
  id: number;
  name: string | null;
  email: string | null;
  performanceProfile: PerformanceProfile;
  updatedAt: Date | string;
};

type TargetSection = 'heart-rate' | 'cycling';

const zones: TempoZone[] = [1, 2, 3, 4, 5];
const targetSections: TargetSection[] = ['heart-rate', 'cycling'];
const subscribePortalReady = () => () => {};
const getPortalClientSnapshot = () => true;
const getPortalServerSnapshot = () => false;
const zoneNames: Record<TempoZone, string> = { 1: 'Recovery', 2: 'Easy', 3: 'Steady', 4: 'Threshold', 5: 'Fast' };
export function ProfileClient({ account }: { account: Account }) {
  const [name, setName] = useState(account.name ?? '');
  const [performanceProfile, setPerformanceProfile] = useState(account.performanceProfile);
  const [savedSnapshot, setSavedSnapshot] = useState(() => getDraftSnapshot(name, performanceProfile));
  const [pendingRestore, setPendingRestore] = useState<RecoveryDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [openSections, setOpenSections] = useState<Set<TargetSection>>(() => new Set());
  const [openAdvanced, setOpenAdvanced] = useState(false);
  const savebarPortalReady = useSyncExternalStore(subscribePortalReady, getPortalClientSnapshot, getPortalServerSnapshot);
  const router = useRouter();
  const { update } = useSession();
  const [revision, setRevision] = useState(() => new Date(account.updatedAt).toISOString());
  const recoveryPayload = getDraftSnapshot(name, performanceProfile);
  const recovery = useDraftRecovery({ userId: account.id, surface: 'profile', resource: 'profile', baseline: revision, payload: recoveryPayload, dirty: recoveryPayload !== savedSnapshot });

  // Deep links such as /profile#cycling open those targets.
  useEffect(() => {
    function openFromHash() {
      const section = window.location.hash.slice(1) as TargetSection;
      if (targetSections.includes(section)) setOpenSections((current) => new Set(current).add(section));
    }
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, []);

  function toggleSection(section: TargetSection) {
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(section)) next.delete(section); else next.add(section);
      return next;
    });
  }

  /** Validation and recovery must never hide the fields they refer to. */
  function reveal(sections: TargetSection[], advanced = false) {
    if (sections.length) setOpenSections((current) => new Set([...current, ...sections]));
    if (advanced) setOpenAdvanced(true);
  }

  function showError(message: string) {
    setError(message);
    const location = sectionForProfileError(message);
    if (location) reveal([location.section], location.advanced);
  }

  function restoreProfile(record: RecoveryDraft, confirmed = false) {
    const recovered = parseProfileRecovery(record.payload);
    if (!recovered) { setError('These changes can’t be opened. Discard them and start again.'); return; }
    if (!confirmed && (recoveryPayload !== savedSnapshot || record.baseline !== revision)) {
      setPendingRestore(record);
      return;
    }
    setName(recovered.name);
    setPerformanceProfile(recovered.profile);
    const changed = changedTargetSections(savedSnapshot, recovered.profile);
    reveal(changed.sections, changed.advanced);
    recovery.restored(record);
    setMessage('Changes restored. Check them, then save.');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    const profileToSave = performanceProfile;
    const submittedSnapshot = getDraftSnapshot(name, profileToSave);
    const profileError = validatePerformanceProfile(profileToSave);
    if (profileError) {
      showError(profileError);
      setSaving(false);
      return;
    }

    let profileSaved = false;
    try {
      const res = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, performanceProfile: profileToSave, expectedUpdatedAt: revision }),
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({ error: 'Could not save your Profile. Try again.' }));
        showError(payload.error ?? 'Could not save your Profile. Try again.');
        setSaving(false);
        return;
      }

      const payload = await res.json() as { updatedAt: string };
      profileSaved = true;
      setRevision(payload.updatedAt);
      recovery.discard();
      setPerformanceProfile(profileToSave);
      setSavedSnapshot(submittedSnapshot);
      await update();
      router.refresh();
      setMessage('Profile saved. New workout blocks use these values for their targets.');
    } catch {
      if (profileSaved) {
        setMessage('Profile saved. If your name doesn’t update, reload the page.');
      } else {
        setError('Could not reach TempoBuilder. Your changes are still here. Try saving again.');
      }
    }
    setSaving(false);
  }

  const heartRateZones = calculateOlympiatoppenHeartRateZones(performanceProfile.heartRateMaxBpm);
  const currentSnapshot = getDraftSnapshot(name, performanceProfile);
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;

  return (
    <>
      <DraftLeaveConfirmation {...recovery.leaveConfirmation} />
      <AlertDialog open={pendingRestore !== null} onOpenChange={(open) => { if (!open) setPendingRestore(null); }}>
        <ConfirmationDialogContent
          title={hasUnsavedChanges ? 'Replace your current unsaved changes with the restored ones?' : 'Restore these changes anyway?'}
          description={pendingRestore?.baseline !== revision
            ? 'Your Profile was saved again after these changes were made. Nothing is saved until you choose Save changes.'
            : 'Nothing is saved until you choose Save changes.'}
          cancelLabel="Cancel"
          confirmLabel="Restore changes"
          onConfirm={() => { if (pendingRestore) restoreProfile(pendingRestore, true); setPendingRestore(null); }}
        />
      </AlertDialog>
      <Surface>
        <DraftRecoveryNotice candidates={recovery.candidates} status={recovery.status} disabled={saving} onRestore={(record) => restoreProfile(record)} onDiscard={recovery.discard} />
        <form id="profile-form" onSubmit={handleSubmit} onChangeCapture={() => { setError(''); setMessage(''); }} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className={formLabelClassName}>Display name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} disabled={saving} className={formFieldClassName} />
            </label>
            <div className="min-w-0 space-y-2">
              <p className={formLabelClassName}>Email</p>
              <p className="flex min-h-10 items-center rounded-lg border border-[var(--border)] bg-[var(--field-surface)] px-3 py-2 text-sm text-[var(--text-secondary)]">
                <span className="min-w-0 wrap-anywhere">{account.email}</span>
              </p>
            </div>
          </div>

          <fieldset id="training-metrics" disabled={saving} className="scroll-mt-20 space-y-3 border-t border-[var(--border)] pt-5">
            <legend className="text-base font-semibold text-[var(--text)]">Training targets</legend>
            <p className="max-w-[68ch] text-sm leading-6 text-[var(--text-secondary)]">Optional. TempoBuilder uses these to turn zones into heart rate and power targets. Leave blank anything you don’t know.</p>
            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              <TargetRow id="heart-rate" title="Heart rate" metric="Maximum heart rate" value={performanceProfile.heartRateMaxBpm ? `${performanceProfile.heartRateMaxBpm}\u00A0bpm` : null} open={openSections.has('heart-rate')} onToggle={() => toggleSection('heart-rate')}>
                <div className="sm:max-w-xs">
                  <MetricInput label="Maximum heart rate (bpm)" value={performanceProfile.heartRateMaxBpm} min={100} max={250} onChange={(heartRateMaxBpm) => setPerformanceProfile((current) => ({ ...current, heartRateMaxBpm }))} />
                </div>
                {heartRateZones ? <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)]">Olympiatoppen heart-rate zones</h3>
                    <p className="mt-1 text-sm leading-5 text-[var(--text-secondary)]">Calculated from your maximum heart rate. I-1 to I-5 are Olympiatoppen&apos;s effort levels; see the <a className="underline decoration-[var(--border)] underline-offset-4 hover:text-[var(--text)]" href="https://olt-skala.nif.no/" target="_blank" rel="noreferrer">Olympiatoppen calculator</a>.</p>
                  </div>
                  <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {zones.map((zone) => {
                      const range = heartRateZones[zone];
                      const percentages = OLYMPIATOPPEN_HEART_RATE_PERCENT_BANDS[zone];
                      return <div key={zone} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 py-2 text-sm">
                        <span className="flex items-center gap-2 font-medium text-[var(--text)]"><span aria-hidden="true" className={`h-3.5 w-1 shrink-0 rounded-full ink-zone-${zone}`} />Zone {zone}&nbsp;– {zoneNames[zone]}</span>
                        <span className="flex gap-x-2 tabular-nums text-[var(--text-secondary)]"><span>I-{zone}</span><span>{percentages.low}–{percentages.high}%</span></span>
                        <span className="tabular-nums text-[var(--text-secondary)]">{range.low}–{range.high}&nbsp;bpm</span>
                      </div>;
                    })}
                  </div>
                </div> : <p className="text-sm text-[var(--text-secondary)]">Add maximum heart rate to calculate your Olympiatoppen heart-rate zones.</p>}
              </TargetRow>

              <TargetRow id="cycling" title="Cycling" metric="Threshold power (FTP)" value={performanceProfile.cycling.ftpWatts ? `${performanceProfile.cycling.ftpWatts}\u00A0W` : null} open={openSections.has('cycling')} onToggle={() => toggleSection('cycling')}>
                <div className="sm:max-w-xs">
                  <MetricInput label="Cycling threshold power (FTP, W)" value={performanceProfile.cycling.ftpWatts} onChange={(ftpWatts) => setPerformanceProfile((current) => ({ ...current, cycling: { ...current.cycling, ftpWatts } }))} />
                </div>
                <AdvancedTargets id="cycling" open={openAdvanced} onToggle={() => setOpenAdvanced((open) => !open)}>
                  <div className="sm:max-w-xs">
                    <MetricInput label="Cycling threshold HR (bpm)" value={performanceProfile.cycling.thresholdHrBpm} onChange={(thresholdHrBpm) => setPerformanceProfile((current) => ({ ...current, cycling: { ...current.cycling, thresholdHrBpm } }))} />
                  </div>
                </AdvancedTargets>
              </TargetRow>

            </div>
            <p className="max-w-[68ch] text-xs leading-5 text-[var(--text-secondary)]">Targets based on your Profile always use your latest values. Fixed targets in saved workouts don’t change.</p>
          </fieldset>
        </form>
      </Surface>

      {savebarPortalReady ? createPortal(<footer className="profile-savebar" aria-label="Profile save controls">
        <div className="profile-savebar__inner">
          <div className="profile-savebar__copy">
            {error ? (
              <p role="alert" className={`${dangerTextClassName} profile-savebar__status`}>
                <span className="profile-savebar__indicator profile-savebar__indicator--error" aria-hidden="true" />
                {error}
              </p>
            ) : (
              <>
                <p role="status" aria-live="polite" aria-atomic="true" className={`profile-savebar__status ${saving ? 'profile-savebar__status--saving' : hasUnsavedChanges ? 'profile-savebar__status--dirty' : 'profile-savebar__status--saved'}`}>
                  <span className={`profile-savebar__indicator ${saving ? 'profile-savebar__indicator--saving' : hasUnsavedChanges ? 'profile-savebar__indicator--dirty' : 'profile-savebar__indicator--saved'}`} aria-hidden="true" />
                  {saving ? 'Saving profile…' : hasUnsavedChanges ? 'Unsaved changes' : 'All changes saved'}
                </p>
                {!hasUnsavedChanges && !saving && message ? <p className={`profile-savebar__detail ${successTextClassName}`}>{message}</p> : null}
              </>
            )}
          </div>
          <button form="profile-form" type="submit" disabled={saving || !hasUnsavedChanges} className={`${primaryButtonClassName} profile-savebar__button max-md:min-h-11`}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </footer>, document.body) : null}
    </>
  );
}

function getDraftSnapshot(name: string, profile: PerformanceProfile): string {
  return JSON.stringify({ name, profile });
}

/** One group of targets with its key value; tapping the row opens its fields. */
function TargetRow({ id, title, metric, value, detail, open, onToggle, children }: { id: TargetSection; title: string; metric: string; value: string | null; detail?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const panelId = `${id}-targets`;
  return <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20">
    <h3 id={`${id}-heading`} className="m-0">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className={`flex min-h-14 w-full items-center gap-3 rounded-lg py-3 text-left transition-colors hover:bg-[var(--raised)] max-md:min-h-16 sm:-mx-2 sm:w-[calc(100%+1rem)] sm:px-2 ${buttonFocusClassName}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-[var(--text)]">{title}</span>
          <span className="block text-xs text-[var(--text-muted)]">{metric}{detail ? `\u00A0– ${detail}` : ''}</span>
        </span>
        {value ? <span className="data shrink-0 text-sm text-[var(--text)]">{value}</span> : <span className="shrink-0 text-sm font-medium text-[var(--brand)]">Add</span>}
        <ChevronDown aria-hidden="true" size={16} strokeWidth={1.8} className={`shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
    </h3>
    {open ? <div id={panelId} className="space-y-4 pb-5 pt-1">{children}</div> : null}
  </section>;
}

function AdvancedTargets({ id, open, onToggle, children }: { id: TargetSection; open: boolean; onToggle: () => void; children: ReactNode }) {
  const panelId = `${id}-advanced-targets`;
  return <div className="border-t border-[var(--border)] pt-3">
    <button type="button" aria-expanded={open} aria-controls={panelId} onClick={onToggle} className={`-ml-2 inline-flex min-h-10 items-center max-md:min-h-11 gap-1.5 rounded-lg px-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--text)] ${buttonFocusClassName}`}>
      <ChevronDown aria-hidden="true" size={16} strokeWidth={1.8} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      Advanced targets
    </button>
    {open ? <div id={panelId} className="mt-3 space-y-5">{children}</div> : null}
  </div>;
}

/** Maps a profile validation message to the section, and whether its Advanced targets, holding that field. */
function sectionForProfileError(message: string): { section: TargetSection; advanced: boolean } | null {
  if (/Maximum heart rate/.test(message)) return { section: 'heart-rate', advanced: false };
  if (/^Cycling/.test(message)) return { section: 'cycling', advanced: /heart rate/.test(message) };
  return null;
}

/** Sections a recovered draft changes relative to the saved profile, so restored values are visible. */
function changedTargetSections(savedSnapshot: string, recovered: PerformanceProfile) {
  const saved = (JSON.parse(savedSnapshot) as { profile: PerformanceProfile }).profile;
  const sections: TargetSection[] = [];
  if (saved.heartRateMaxBpm !== recovered.heartRateMaxBpm) sections.push('heart-rate');
  const hrChanged = saved.cycling.thresholdHrBpm !== recovered.cycling.thresholdHrBpm;
  if (hrChanged || saved.cycling.ftpWatts !== recovered.cycling.ftpWatts) sections.push('cycling');
  return { sections, advanced: hrChanged };
}

function MetricInput({ label, value, onChange, min = 1, max = 1000000 }: { label: string; value: number | null; onChange: (value: number | null) => void; min?: number; max?: number }) {
  const inputId = useId();
  return <div className="block space-y-2"><label htmlFor={inputId} className={formLabelClassName}>{label}</label><input id={inputId} className={formFieldClassName} type="number" min={min} max={max} step="1" value={value ?? ''} onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))} /></div>;
}
