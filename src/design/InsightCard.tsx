import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon, type AppIconName } from '@/design/Icons';
import { chatPrefillHref } from '@/utils/chatPrefill';
import { useAskAiActions } from '@/features/chat/session/askAi';

export interface InsightAction {
  label: string;
  /** In-app route ("/portfolio"). Use this or `onClick`. */
  to?: string;
  onClick?: () => void;
}

export interface InsightCardProps {
  title: ReactNode;
  /** One plain sentence. A ReactNode so amounts can go through the masking formatters. */
  sentence: ReactNode;
  icon?: AppIconName;
  /** Optional primary action ("See concentration"). */
  action?: InsightAction;
  /** Question to open Ask AI with (typed in the composer, never sent for the user). */
  askAi?: string;
  askAiLabel?: string;
  /** A model wrote the words: show a small "AI" mark after the title. */
  ai?: boolean;
  /** Shown beside the "AI" mark: when it was written, if its numbers are from earlier. */
  aiNote?: string;
  /** Hide this one insight. The dismiss button shows only when this is given. */
  onDismiss?: () => void;
  /** "Don't show this kind again". The overflow menu shows only when this is given. */
  onMute?: () => void;
  /** 'row': no card of its own, for a list inside one card (`InsightList variant="rows"`). */
  variant?: 'card' | 'row';
  className?: string;
}

const linkClass =
  'inline-flex min-h-10 items-center rounded-md text-[13px] md:min-h-8 font-medium text-cp-accent hover:underline';
const iconButtonClass =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-transparent text-cp-muted md:h-8 md:w-8 transition-colors duration-150 hover:bg-cp-canvas hover:text-cp-text';

/**
 * One insight: what we noticed, in a sentence, with at most one action and an
 * "Ask AI" link. Quiet card: hairline, no shadow, accent only on the actions.
 *
 * Layout: the icon, the title and the controls share the first row; the
 * sentence and the links run the full width of the card underneath, so a
 * narrow card stays short.
 */
export function InsightCard({
  title,
  sentence,
  icon = 'spark',
  action,
  askAi,
  askAiLabel = 'Ask AI',
  ai = false,
  aiNote,
  onDismiss,
  onMute,
  variant = 'card',
  className = '',
}: InsightCardProps) {
  const askAiActions = useAskAiActions();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent | MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <article
      aria-labelledby={titleId}
      data-variant={variant}
      className={`flex min-w-0 flex-col ${
        variant === 'row'
          ? `border-t border-cp-border py-2.5 ${action || askAi ? 'pb-0.5' : ''}`
          : // The links bring their own (touch sized) height, so the card needs less room under them.
            `rounded-cp-md border border-cp-border bg-cp-card p-4 ${action || askAi ? 'pb-2' : ''}`
      } ${className}`}
    >
      {/* Title row: icon, title, controls. The sentence and links below span the whole card. */}
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cp-accent-soft text-cp-accent"
        >
          <AppIcon name={icon} size={15} color="currentColor" />
        </span>
        <h3 id={titleId} className="m-0 min-w-0 flex-1 py-1 text-sm font-medium leading-5 text-cp-text">
          {title}
          {ai && (
            <span
              title={aiNote ? `Written by AI at that time; its numbers are from then` : 'Written by AI from numbers the app worked out'}
              className="ml-1.5 inline-block whitespace-nowrap rounded bg-cp-accent-soft px-1 align-[1px] text-[10px] font-medium leading-4 text-cp-accent"
              data-testid="insight-ai-mark"
            >
              <span aria-hidden="true">AI{aiNote ? ` · ${aiNote}` : ''}</span>
              <span className="sr-only">, written by AI{aiNote ? `, ${aiNote}` : ''}</span>
            </span>
          )}
        </h3>
        {(onMute || onDismiss) && (
          <div className="-my-1.5 -mr-1.5 flex shrink-0 items-start md:-my-0.5">
            {onMute && (
              <div ref={menuRef} className="relative">
                <button
                  ref={menuButtonRef}
                  type="button"
                  aria-label="More options"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-controls={menuOpen ? menuId : undefined}
                  onClick={() => setMenuOpen((open) => !open)}
                  className={iconButtonClass}
                >
                  <AppIcon name="more" size={16} color="currentColor" />
                </button>
                {menuOpen && (
                  <div
                    id={menuId}
                    role="menu"
                    className="absolute right-0 top-full z-20 mt-1 min-w-[13rem] rounded-cp border border-cp-border bg-cp-card p-1"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      autoFocus
                      onClick={() => {
                        setMenuOpen(false);
                        onMute();
                      }}
                      className="flex min-h-10 w-full items-center gap-2 whitespace-nowrap md:min-h-9 rounded-lg bg-transparent px-2.5 text-left text-[13px] text-cp-text hover:bg-cp-canvas"
                    >
                      <AppIcon name="mute" size={15} color="currentColor" className="text-cp-muted" />
                      Don&apos;t show this kind again
                    </button>
                  </div>
                )}
              </div>
            )}
            {onDismiss && (
              <button type="button" aria-label="Dismiss" onClick={onDismiss} className={iconButtonClass}>
                <AppIcon name="close" size={16} color="currentColor" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* A row keeps the sentence and its links on one line where there is room. */}
      <div className={variant === 'row' ? 'md:flex md:flex-wrap md:items-center md:gap-x-4 md:pl-10 [&>div]:md:mt-0' : 'contents'}>
        <p className={`m-0 text-[13px] leading-5 text-cp-muted ${variant === 'row' ? '' : 'mt-1.5'}`}>{sentence}</p>
        {(action || askAi) && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0">
            {action &&
              (action.to ? (
                <Link to={action.to} onClick={action.onClick} className={linkClass}>
                  {action.label}
                </Link>
              ) : (
                <button type="button" onClick={action.onClick} className={`${linkClass} bg-transparent p-0`}>
                  {action.label}
                </button>
              ))}
            {askAi && (
              <Link
                to={chatPrefillHref(askAi)}
                className={linkClass}
                onClick={(event) => {
                  // Inside the app the question opens beside this page, typed but not sent.
                  if (!askAiActions || event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  askAiActions.openDrawer(askAi);
                }}
              >
                {askAiLabel}
              </Link>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
