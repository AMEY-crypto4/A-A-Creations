// Command palette (Ctrl K / Cmd K): jump to any section, start a common action, or open a lead or client by
// name. A modal <dialog> holding an ARIA 1.2 combobox: the input owns a listbox of options through
// aria-controls and aria-activedescendant, so focus never leaves the input while arrow keys move the highlight.
// Lead and client names come from the existing GET /api/leads?q= and GET /api/clients?q= endpoints.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { get } from '../api.ts';
import { modules } from '../modules/registry.ts';
import { navigate } from '../nav.ts';
import { matchScore, rankEntries } from '../palette-match.ts';
import { LEAD_STATUS_LABEL, STAGE_LABEL } from '../../shared/constants.ts';
import type { Client, Lead } from '../types.ts';
import { Icon } from './Icon.tsx';
import type { IconName } from './Icon.tsx';

type Kind = 'action' | 'section' | 'lead' | 'client';

interface PaletteItem {
  id: string;
  kind: Kind;
  label: string;
  hint: string;
  icon: IconName;
  to: string;
  keywords?: readonly string[];
}

/** Common actions that already exist as routes in modules/registry.ts. */
const ACTIONS: PaletteItem[] = [
  { id: 'action-new-lead', kind: 'action', label: 'New lead', hint: 'Leads', icon: 'plus', to: '/leads/new', keywords: ['add lead', 'prospect'] },
  { id: 'action-find-leads', kind: 'action', label: 'Find leads nearby', hint: 'Find leads', icon: 'finder', to: '/finder', keywords: ['search businesses', 'map', 'openstreetmap'] },
  { id: 'action-import-leads', kind: 'action', label: 'Import leads', hint: 'Leads', icon: 'upload', to: '/leads/import', keywords: ['csv', 'vcard', 'upload'] },
  { id: 'action-new-client', kind: 'action', label: 'New client', hint: 'Clients', icon: 'plus', to: '/clients/new', keywords: ['add client'] },
  { id: 'action-new-quote', kind: 'action', label: 'New quote', hint: 'Quotes', icon: 'quotes', to: '/quotes/new', keywords: ['estimate'] },
  { id: 'action-new-invoice', kind: 'action', label: 'New invoice', hint: 'Invoices', icon: 'invoices', to: '/invoices/new', keywords: ['bill'] },
  { id: 'action-new-project', kind: 'action', label: 'New project', hint: 'Projects', icon: 'projects', to: '/projects/new' },
  { id: 'action-new-proposal', kind: 'action', label: 'New proposal', hint: 'Proposals & agreements', icon: 'proposals', to: '/tools/proposals/new' },
  { id: 'action-new-website', kind: 'action', label: 'New website', hint: 'Site generator', icon: 'sitegen', to: '/tools/sitegen/new', keywords: ['site', 'catalogue'] }
];

/** Extra words that should find a section. */
const SECTION_KEYWORDS: Record<string, readonly string[]> = {
  home: ['today', 'dashboard', 'follow-ups'],
  finder: ['nearby', 'map', 'search businesses'],
  pipeline: ['board', 'kanban', 'stages'],
  quotes: ['estimate'],
  invoices: ['bill', 'payment', 'gst'],
  profile: ['business', 'udyam', 'gstin', 'address'],
  pricing: ['price', 'margin', 'packages'],
  logo: ['brand', 'colours'],
  qr: ['upi', 'qr code'],
  templates: ['message', 'whatsapp', 'email'],
  audit: ['website check', 'speed', 'seo'],
  sitegen: ['website', 'catalogue site'],
  compliance: ['privacy', 'consent', 'rights request', 'breach', 'dpdp', 'retention'],
  proposals: ['agreement', 'contract'],
  settings: ['backup', 'password', 'security', 'audit log', 'users']
};

const SECTIONS: PaletteItem[] = modules.map((m) => ({
  id: `section-${m.id}`,
  kind: 'section',
  label: m.title,
  hint: m.group,
  icon: m.icon,
  to: m.route,
  keywords: SECTION_KEYWORDS[m.id] ?? []
}));

const GROUP_LABEL: Record<Kind, string> = { action: 'Actions', section: 'Sections', lead: 'Leads', client: 'Clients' };
const KIND_ORDER: Kind[] = ['action', 'section', 'lead', 'client'];
const MAX_PER_KIND = 6;
const MIN_SEARCH = 2;

function leadItem(l: Lead): PaletteItem {
  return {
    id: `lead-${l.id}`,
    kind: 'lead',
    label: l.business_name || l.contact_name,
    hint: ['Lead', LEAD_STATUS_LABEL[l.status], l.contact_name !== l.business_name ? l.contact_name : '', l.city].filter(Boolean).join(' · '),
    icon: 'leads',
    to: `/leads/${l.id}`
  };
}

function clientItem(c: Client): PaletteItem {
  return {
    id: `client-${c.id}`,
    kind: 'client',
    label: c.business_name || c.contact_name,
    hint: ['Client', STAGE_LABEL[c.stage], c.contact_name !== c.business_name ? c.contact_name : '', c.city].filter(Boolean).join(' · '),
    icon: 'clients',
    to: `/clients/${c.id}`
  };
}

/** Name matches first, then whatever else the server matched (phone, city, tags). */
function byName<T extends { business_name: string; contact_name: string }>(q: string, rows: T[]): T[] {
  return rows
    .map((row, i) => ({ row, i, s: Math.max(matchScore(q, row.business_name), matchScore(q, row.contact_name)) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, MAX_PER_KIND)
    .map((x) => x.row);
}

/** Leads and clients whose name matches, from the existing list endpoints (debounced, newest query wins). */
function useRecordSearch(query: string): { items: PaletteItem[]; searching: boolean } {
  const [items, setItems] = useState<PaletteItem[]>([]);
  const [searching, setSearching] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const q = query.trim();
    const mine = ++seq.current;
    if (q.length < MIN_SEARCH) {
      setItems([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      const param = encodeURIComponent(q.slice(0, 100));
      Promise.all([
        get<{ leads: Lead[] }>(`/api/leads?q=${param}`).catch(() => ({ leads: [] as Lead[] })),
        get<{ clients: Client[] }>(`/api/clients?q=${param}`).catch(() => ({ clients: [] as Client[] }))
      ])
        .then(([l, c]) => {
          if (seq.current !== mine) return;
          setItems([...byName(q, l.leads).map(leadItem), ...byName(q, c.clients).map(clientItem)]);
        })
        .finally(() => {
          if (seq.current === mine) setSearching(false);
        });
    }, 150);
    return () => clearTimeout(timer);
  }, [query]);
  return { items, searching };
}

export function CommandPalette({ onClose, onNavigate }: { onClose: () => void; onNavigate: (to: string) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [query, setQuery] = useState('');
  // The highlighted option, by item id, so it survives lead and client results arriving later. null = the first.
  const [activeId, setActiveId] = useState<string | null>(null);
  const records = useRecordSearch(query);

  // Opened as a modal: the rest of the page is inert, so focus and clicks stay inside.
  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
    inputRef.current?.focus();
  }, []);

  const groups = useMemo(() => {
    const local = rankEntries(query, [...ACTIONS, ...SECTIONS]);
    const all = [...local, ...records.items];
    return KIND_ORDER.map((kind) => ({ kind, items: all.filter((i) => i.kind === kind) })).filter((g) => g.items.length);
  }, [query, records.items]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const found = flat.findIndex((item) => item.id === activeId);
  const activeIndex = found >= 0 ? found : flat.length ? 0 : -1;
  const optionId = (i: number) => `${baseId}-opt-${i}`;
  const setActive = (i: number) => setActiveId(flat[i]?.id ?? null);

  useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: 'nearest' });
  });

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onNavigate(item.to);
  };

  const onInputKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!flat.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((activeIndex + 1) % flat.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((activeIndex - 1 + flat.length) % flat.length);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      setActive(Math.min(flat.length - 1, activeIndex + 5));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 5));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(flat[activeIndex]);
    }
  };

  // Esc closes; Tab and Shift+Tab cycle between the input and the close button (focus stays in the dialog).
  const onDialogKey = (e: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])') ?? []);
    if (!focusables.length) return;
    const at = focusables.indexOf(document.activeElement as HTMLElement);
    const next = e.shiftKey ? (at <= 0 ? focusables.length - 1 : at - 1) : at < 0 || at === focusables.length - 1 ? 0 : at + 1;
    e.preventDefault();
    focusables[next]?.focus();
  };

  const expanded = flat.length > 0;
  const status = expanded
    ? `${flat.length} result${flat.length === 1 ? '' : 's'}${records.searching ? ', searching leads and clients' : ''}`
    : records.searching
      ? 'Searching leads and clients'
      : 'No matches';
  let n = -1;

  return (
    <dialog
      ref={dialogRef}
      className="palette glass--blur"
      aria-label="Search or jump to"
      aria-modal="true"
      onKeyDown={onDialogKey}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the <dialog> itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="palette-field">
        <Icon name="search" size={18} />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search or jump to"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          placeholder="Search or jump to…"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={query}
          onChange={(e) => {
            // A new query highlights its best match.
            setQuery(e.target.value);
            setActiveId(null);
          }}
          onKeyDown={onInputKey}
        />
        <button type="button" className="palette-esc" onClick={onClose}>
          Esc<span className="sr-only"> (close)</span>
        </button>
      </div>
      <div className="palette-list" id={listId} role="listbox" aria-label="Results" hidden={!expanded}>
        {groups.map((g) => (
          <div role="group" key={g.kind} aria-labelledby={`${baseId}-g-${g.kind}`} className="palette-group">
            <div className="palette-group-label" id={`${baseId}-g-${g.kind}`} role="presentation">
              {GROUP_LABEL[g.kind]}
            </div>
            {g.items.map((item) => {
              n += 1;
              const i = n;
              const selected = i === activeIndex;
              return (
                <div
                  key={item.id}
                  id={optionId(i)}
                  role="option"
                  aria-selected={selected}
                  // Name from the label ("Leads"); the hint ("Work") is the description, read after it.
                  aria-describedby={`${optionId(i)}-h`}
                  className="palette-option"
                  data-testid={`palette-${item.id}`}
                  onMouseMove={() => {
                    if (!selected) setActive(i);
                  }}
                  // Keep focus in the input; the click then chooses the option.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(item)}
                >
                  <span className="palette-icon" aria-hidden="true">
                    <Icon name={item.icon} size={16} />
                  </span>
                  <span className="palette-text">
                    <span className="palette-label">{item.label}</span>
                    <span className="palette-hint" id={`${optionId(i)}-h`} aria-hidden="true">
                      {item.hint}
                    </span>
                  </span>
                  {selected ? (
                    <span className="palette-enter" aria-hidden="true">
                      <Icon name="enter" size={14} />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p className={expanded ? 'sr-only' : 'palette-empty'} role="status" aria-live="polite">
        {status}
      </p>
      <p className="palette-foot" aria-hidden="true">
        <span>
          <kbd>↑</kbd> <kbd>↓</kbd> to move
        </span>
        <span>
          <kbd>Enter</kbd> to open
        </span>
        <span>
          <kbd>Esc</kbd> to close
        </span>
      </p>
    </dialog>
  );
}
