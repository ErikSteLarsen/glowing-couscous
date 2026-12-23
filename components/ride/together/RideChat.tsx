'use client';

import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { SendHorizontal, Trash2 } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { rideNow } from '@/lib/ride/ride-clock';
import { CHAT_MAX } from '@/lib/ride-together/chat';
import type { ChatMessage, Together } from '@/lib/ride-together/client';

/** How long a new message stays over the closed input, and how much of that it spends fading. */
const SHOW_MS = 10_000, FADE_MS = 1500;
const SHOWN = 4;
/** Where Enter already means something. */
const TAKES_ENTER = 'a, button, input, textarea, select, summary, [contenteditable="true"], [role="menu"]';
const textShadow = { textShadow: '0 1px 2px rgb(0 0 0 / 90%), 0 0 8px rgb(0 0 0 / 60%)' };
const icon = `pointer-events-auto grid shrink-0 place-items-center rounded-md text-white/80 control-hover:bg-white/10 ${buttonFocusClassName}`;

const line = ({ name, text }: ChatMessage) => <><span className="mr-0.5 font-semibold text-[#9ed2f5]">{name}</span> {text}</>;

/** A new message over the closed input. Its age sets where the fade is, so showing it again does not restart it. */
function Fading({ message }: { message: ChatMessage }) {
  const [age] = useState(() => rideNow() - message.at!);
  return (
    <li className="line-clamp-2 shrink-0 break-words px-2 motion-safe:animate-[ride-chat-fade_linear_forwards]" style={{ animationDuration: `${FADE_MS}ms`, animationDelay: `${SHOW_MS - FADE_MS - age}ms` }}>
      {line(message)}
    </li>
  );
}

/** Messages between everyone on the course: one input, with what was just said above it. */
export const RideChat = memo(function RideChat({ link, company, live }: { link: Together; company: boolean; live: boolean }) {
  const { ready, messages } = useSyncExternalStore(link.chat.subscribe, link.chat.read, link.chat.read);
  const [readyLink, setReadyLink] = useState<Together | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(rideNow);
  const rootRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  if (ready && readyLink !== link) setReadyLink(link);
  if (!live && open) setOpen(false);
  const visible = live && (ready || readyLink === link) && (company || messages.length > 0 || open || draft !== '');
  const recent = messages.filter(({ at }) => at !== null && at + SHOW_MS > now).slice(-SHOWN);
  const heard = messages.findLast(({ at, mine }) => at !== null && !mine);
  /** When the next message over the input is over. */
  const expiry = recent.length ? Math.min(...recent.map(({ at }) => at! + SHOW_MS)) : null;

  const close = () => {
    setOpen(false);
    setFailed(false);
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && rootRef.current?.contains(focused)) focused.blur();
  };

  useEffect(() => {
    if (expiry === null) return;
    const timer = setTimeout(() => setNow(rideNow()), Math.max(0, expiry - rideNow()) + 50);
    return () => clearTimeout(timer);
  }, [expiry]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.repeat || event.isComposing || event.defaultPrevented) return;
      if ((event.target as HTMLElement | null)?.closest?.(TAKES_ENTER) || document.querySelector('dialog:modal')) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);

  // Messages never reach up over the panels at the top, or past where the panels start, under the header.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!open) atBottom.current = true;
    if (!root) return;
    const fit = () => {
      const overlay = root.closest('[data-course-overlay]');
      const box = root.getBoundingClientRect();
      let top = overlay ? overlay.getBoundingClientRect().top + parseFloat(getComputedStyle(overlay).paddingTop) : 0;
      for (const panel of overlay?.querySelectorAll('[data-course-top-panel]') ?? []) {
        const { left, right, bottom } = panel.getBoundingClientRect();
        if (left < box.right && right > box.left) top = Math.max(top, bottom + 4);
      }
      const room = box.top - top - 4;
      // Over the closed input, whole lines only: 18 px each and 4 px between messages.
      root.style.setProperty('--chat-room', `${open ? Math.max(80, Math.floor(room)) : Math.max(40, Math.floor((room + 4) / 22) * 22 - 4)}px`);
      const list = listRef.current;
      if (list && atBottom.current) list.scrollTop = list.scrollHeight;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [visible, open, messages]);

  if (!visible) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (text && !link.say(text)) {
      setFailed(true);
      return;
    }
    setDraft('');
    setNow(rideNow());
    close();
  };

  return (
    <form
      ref={rootRef}
      aria-label="Course chat"
      onSubmit={submit}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          close();
        } else if (event.key === 'Enter' && (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault();
      }}
      className="relative w-full max-w-[20rem] text-[13px] leading-[18px] text-white [contain:inline-size]"
    >
      <div className="absolute bottom-full left-0 mb-1 w-full">
        {open ? (
          <div
            ref={listRef}
            tabIndex={-1}
            onScroll={({ currentTarget: list }) => { atBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 8; }}
            className="pointer-events-auto max-h-[min(15rem,40dvh,var(--chat-room))] overflow-y-auto overscroll-contain rounded-lg bg-[rgb(11_15_21/0.45)] py-1 outline-none"
            style={textShadow}
          >
            {messages.length === 0 ? <p className="px-2 py-1 text-white/70">No messages yet</p> : (
              <ul>
                {messages.map((message) => (
                  <li key={message.id} className="flex items-start gap-1 px-2 py-0.5">
                    <span className="min-w-0 flex-1 self-center break-words">{line(message)}</span>
                    {message.mine && (
                      <button type="button" aria-label="Delete your message" className={`${icon} size-7 pointer-coarse:size-11`} onClick={() => { link.unsay(message.id); listRef.current?.focus(); }}>
                        <Trash2 aria-hidden="true" size={14} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : recent.length > 0 && (
          <ul className="flex max-h-[var(--chat-room)] flex-col justify-end gap-1 overflow-hidden" style={textShadow}>
            {recent.map((message) => <Fading key={message.id} message={message} />)}
          </ul>
        )}
        {open && failed && <p role="status" className="mt-1 px-2 text-xs text-white/80" style={textShadow}>Not sent. Try again in a moment.</p>}
      </div>
      <div className="pointer-events-auto flex min-h-9 items-center rounded-lg border border-white/15 bg-[rgb(11_15_21/0.35)] focus-within:border-white/60 focus-within:bg-[rgb(11_15_21/0.6)] pointer-coarse:min-h-11">
        <input
          ref={inputRef}
          value={draft}
          maxLength={CHAT_MAX}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Message everyone on this course"
          placeholder={ready ? 'Message riders here' : 'Reconnecting…'}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => { setDraft(event.target.value); setFailed(false); }}
          className="w-full min-w-0 flex-1 self-stretch bg-transparent px-2.5 text-base text-white placeholder:text-white/70 focus-visible:outline-none [@media(pointer:fine)]:@md:text-[13px]"
        />
        {draft !== '' ? (
          // Pressing it must not take the focus, or a phone's keyboard closes before the send.
          <button type="submit" aria-label="Send" onMouseDown={(event) => event.preventDefault()} className={`${icon} size-8 pointer-coarse:size-10`}>
            <SendHorizontal aria-hidden="true" size={15} />
          </button>
        ) : !open && <kbd aria-hidden="true" className="mr-2 hidden shrink-0 font-sans text-[11px] text-white/50 [@media(pointer:fine)]:@md:block">Enter</kbd>}
      </div>
      <p aria-live="polite" className="sr-only">{heard ? `${heard.name}: ${heard.text}` : ''}</p>
    </form>
  );
});
