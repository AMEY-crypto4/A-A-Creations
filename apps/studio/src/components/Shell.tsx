// The workbench: glass title bar (with the command palette button), glass sidebar (from the module registry),
// file tabs (one per open page, kept mounted while hidden so unsaved forms survive switching), and the status
// bar. Ctrl K / Cmd K opens the command palette from anywhere in the signed-in app.
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ErrorInfo, KeyboardEvent, ReactNode } from 'react';
import { modules, NAV_GROUPS } from '../modules/registry.ts';
import type { PageProps, StudioModule } from '../modules/types.ts';
import { matchPattern, navigate, parseHash, specificity, takeReplaceFlag } from '../nav.ts';
import { TabContext } from '../hooks.ts';
import type { TabApi } from '../hooks.ts';
import { BrandMark, Icon } from './Icon.tsx';
import { Toaster, useConfirm } from './ui.tsx';
import { CommandPalette } from './CommandPalette.tsx';
import { isPaletteShortcut, shortcutLabel } from '../palette-match.ts';
import { formatDate, todayIso } from '../format.ts';
import type { AuthStatus } from '../types.ts';

function platformName(): string {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return nav.userAgentData?.platform || nav.platform || nav.userAgent;
}

/** Visible and focusable (not inside a hidden tab panel or a closed dialog). */
function canFocus(el: HTMLElement | null): el is HTMLElement {
  return !!el && el.isConnected && el !== document.body && el.getClientRects().length > 0;
}

interface ResolvedRoute {
  module: StudioModule;
  component: ComponentType<PageProps>;
  title: string;
  params: Record<string, string>;
}

const ROUTES = modules
  .flatMap((m) => [{ pattern: m.route, component: m.component, title: m.title, module: m }, ...(m.routes ?? []).map((r) => ({ pattern: r.path, component: r.component, title: r.title, module: m }))])
  .sort((a, b) => specificity(b.pattern) - specificity(a.pattern));

function NotFoundPage({ path }: PageProps) {
  return (
    <div className="page">
      <h1>Page not found</h1>
      <p className="muted">Nothing lives at {path}.</p>
      <a className="btn" href="#/">
        Go to Home
      </a>
    </div>
  );
}

const homeModule = modules[0] as StudioModule;

export function resolve(path: string): ResolvedRoute {
  for (const r of ROUTES) {
    const params = matchPattern(r.pattern, path);
    if (params) return { module: r.module, component: r.component, title: r.title, params };
  }
  return { module: homeModule, component: NotFoundPage, title: 'Not found', params: {} };
}

interface Tab {
  id: string;
  key: string;
  title: string;
  dirty: boolean;
}

const STORE_KEY = 'studio.tabs.v1';
const MAX_TABS = 12;
let tabSeq = 0;
const newTabId = () => `t${Date.now().toString(36)}${(tabSeq++).toString(36)}`;

function loadTabs(): { tabs: Tab[]; active: string } {
  try {
    const raw = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null') as { tabs: Array<{ key: string; title: string }>; active: string } | null;
    if (raw && Array.isArray(raw.tabs) && raw.tabs.length) {
      const tabs = raw.tabs.slice(0, MAX_TABS).map((t) => ({ id: newTabId(), key: String(t.key), title: String(t.title), dirty: false }));
      const active = tabs.find((t) => t.key === raw.active)?.id ?? (tabs[0] as Tab).id;
      return { tabs, active };
    }
  } catch {
    // ignore broken storage
  }
  return { tabs: [], active: '' };
}

class PanelBoundary extends Component<{ children: ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(err: unknown) {
    return { error: err instanceof Error ? err.message : 'Unexpected error' };
  }
  componentDidCatch(err: Error, info: ErrorInfo) {
    console.warn('Page error', err, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="page">
          <div className="notice error" role="alert">
            <div className="notice-body">
              <strong>This page hit a problem.</strong>
              <div>{this.state.error}</div>
            </div>
          </div>
          <button type="button" className="btn" onClick={() => this.setState({ error: '' })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Panel({ tab, active, api }: { tab: Tab; active: boolean; api: TabApi }) {
  const loc = useMemo(() => parseHash(tab.key), [tab.key]);
  const route = useMemo(() => resolve(loc.path), [loc.path]);
  const Page = route.component;
  return (
    <div className="panel" hidden={!active} data-active={active ? 'true' : 'false'} data-route={loc.path}>
      <TabContext.Provider value={api}>
        <PanelBoundary>
          <Page params={route.params} query={loc.query} path={loc.path} />
        </PanelBoundary>
      </TabContext.Provider>
    </div>
  );
}

export function Workbench({ status, onSignOut, banner }: { status: AuthStatus; onSignOut: () => void; banner?: ReactNode }) {
  const initial = useRef(loadTabs());
  const [tabs, setTabs] = useState<Tab[]>(initial.current.tabs);
  const [activeId, setActiveId] = useState(initial.current.active);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const [confirmDialog, confirm] = useConfirm();

  // Content panels fade up once after sign-in (CSS, behind prefers-reduced-motion); tab switches do not replay it.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 900);
    return () => clearTimeout(t);
  }, []);

  // Command palette: remembers what had focus, and gives it back on Esc.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shortcut = useMemo(() => shortcutLabel(platformName()), []);
  const openPalette = useCallback(() => {
    const el = document.activeElement;
    returnFocus.current = el instanceof HTMLElement ? el : null;
    setPaletteOpen(true);
  }, []);
  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    const back = returnFocus.current;
    returnFocus.current = null;
    // After React removes the dialog, so the page is no longer inert.
    requestAnimationFrame(() => (canFocus(back) ? back : triggerRef.current)?.focus());
  }, []);
  const paletteNavigate = useCallback((to: string) => {
    setPaletteOpen(false);
    returnFocus.current = null;
    navigate(to);
    requestAnimationFrame(() => document.getElementById('main')?.focus());
  }, []);
  const paletteOpenRef = useRef(paletteOpen);
  paletteOpenRef.current = paletteOpen;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!isPaletteShortcut(e) || e.repeat) return;
      // Another modal (confirm, log contact) owns the keyboard until it is closed.
      if (document.querySelector('dialog[open]:not(.palette)')) return;
      e.preventDefault();
      if (paletteOpenRef.current) closePalette();
      else openPalette();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openPalette, closePalette]);

  // Open / focus / replace a tab for the current hash.
  const syncFromHash = useCallback(() => {
    const loc = parseHash(window.location.hash);
    const replace = takeReplaceFlag();
    const list = tabsRef.current;
    const title = resolve(loc.path).title;
    if (replace) {
      const current = list.find((t) => t.id === activeRef.current);
      if (current) {
        const existing = list.find((t) => t.key === loc.key && t.id !== current.id);
        const id = newTabId();
        const next = list.filter((t) => t !== existing).map((t) => (t.id === current.id ? { id, key: loc.key, title, dirty: false } : t));
        setTabs(next);
        setActiveId(id);
        return;
      }
    }
    const found = list.find((t) => t.key === loc.key);
    if (found) {
      setActiveId(found.id);
      return;
    }
    const id = newTabId();
    const at = list.findIndex((t) => t.id === activeRef.current);
    let next = [...list];
    next.splice(at >= 0 ? at + 1 : next.length, 0, { id, key: loc.key, title, dirty: false });
    while (next.length > MAX_TABS) {
      const victim = next.find((t) => t.id !== id && !t.dirty);
      if (!victim) break;
      next = next.filter((t) => t !== victim);
    }
    setTabs(next);
    setActiveId(id);
  }, []);

  useEffect(() => {
    if (!window.location.hash && initial.current.tabs.length) {
      const active = initial.current.tabs.find((t) => t.id === initial.current.active);
      if (active) window.history.replaceState(null, '', `#${active.key}`);
    }
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [syncFromHash]);

  // Persist open tabs for this browser session.
  useEffect(() => {
    const active = tabs.find((t) => t.id === activeId);
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ tabs: tabs.map((t) => ({ key: t.key, title: t.title })), active: active?.key ?? '' }));
  }, [tabs, activeId]);

  const activeTab = tabs.find((t) => t.id === activeId);
  const activeModule = activeTab ? resolve(parseHash(activeTab.key).path).module : homeModule;

  useEffect(() => {
    document.title = `${activeTab?.title ?? 'Home'} · A&A Studio`;
  }, [activeTab?.title]);

  const closeTab = useCallback(
    async (id: string) => {
      const list = tabsRef.current;
      const tab = list.find((t) => t.id === id);
      if (!tab) return;
      if (tab.dirty) {
        const ok = await confirm({ title: 'Close without saving?', body: `"${tab.title}" has changes that are not saved.`, confirmLabel: 'Close tab', danger: true });
        if (!ok) return;
      }
      const index = list.indexOf(tab);
      const next = list.filter((t) => t.id !== id);
      setTabs(next);
      if (activeRef.current === id) {
        const neighbour = next[index] ?? next[index - 1];
        if (neighbour) navigate(neighbour.key);
        else navigate('/');
      }
    },
    [confirm]
  );

  // Stable per-tab APIs so pages can depend on them in effects.
  const apis = useRef(new Map<string, TabApi>());
  const apiFor = (tab: Tab, active: boolean): TabApi => {
    const cached = apis.current.get(tab.id);
    if (cached && cached.active === active) return cached;
    const api: TabApi = {
      id: tab.id,
      active,
      setTitle: cached?.setTitle ?? ((title: string) => setTabs((list) => list.map((t) => (t.id === tab.id && t.title !== title ? { ...t, title } : t)))),
      setDirty: cached?.setDirty ?? ((dirty: boolean) => setTabs((list) => list.map((t) => (t.id === tab.id && t.dirty !== dirty ? { ...t, dirty } : t)))),
      close: cached?.close ?? (() => void closeTab(tab.id))
    };
    apis.current.set(tab.id, api);
    return api;
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tabbar .tab-button'));
    let target = -1;
    if (e.key === 'ArrowRight') target = (index + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') target = (index - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') target = 0;
    else if (e.key === 'End') target = buttons.length - 1;
    else if (e.key === 'Delete') {
      e.preventDefault();
      const tab = tabs[index];
      if (tab) void closeTab(tab.id);
      return;
    }
    if (target >= 0) {
      e.preventDefault();
      buttons[target]?.focus();
    }
  };

  return (
    <div className={`workbench${intro ? ' intro' : ''}`}>
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        document.getElementById('main')?.focus();
      }}>
        Skip to content
      </a>
      <header className="titlebar glass glass--blur">
        <div className="brand">
          <BrandMark />
          <span className="brand-name">A&amp;A Studio</span>
          <span className="brand-sub">local workbench</span>
        </div>
        <div className="spacer" />
        <button
          ref={triggerRef}
          type="button"
          className="palette-trigger"
          onClick={openPalette}
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          data-testid="palette-trigger"
        >
          <Icon name="search" size={16} />
          <span className="palette-trigger-text">Search or jump to…</span>
          <kbd aria-hidden="true">{shortcut}</kbd>
        </button>
        <span className="who">Signed in as {status.user?.username ?? 'owner'}</span>
        <button type="button" className="btn small ghost" onClick={onSignOut}>
          <Icon name="logout" /> Sign out
        </button>
      </header>

      <nav className="sidebar glass glass--blur" aria-label="Studio sections">
        {NAV_GROUPS.map((group) => {
          const items = modules.filter((m) => m.group === group);
          if (!items.length) return null;
          return (
            <div className="nav-group" key={group}>
              <div className="nav-heading" id={`nav-${group}`}>
                {group}
              </div>
              <ul className="nav-list" aria-labelledby={`nav-${group}`}>
                {items.map((m) => (
                  <li key={m.id}>
                    <a
                      className="nav-item"
                      href={`#${m.route}`}
                      aria-current={activeModule.id === m.id ? 'page' : undefined}
                      data-testid={`nav-${m.id}`}
                      title={m.title}
                    >
                      <Icon name={m.icon} size={17} />
                      <span className="nav-label">{m.title}</span>
                      {m.status === 'coming' ? <span className="nav-tag">next</span> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="main">
        <nav className="tabbar" aria-label="Open pages">
          {tabs.map((t, i) => {
            const mod = resolve(parseHash(t.key).path).module;
            const active = t.id === activeId;
            return (
              <div className="tab" data-active={active ? 'true' : 'false'} key={t.id}>
                <button
                  type="button"
                  className="tab-button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(t.key)}
                  onKeyDown={(e) => onTabKey(e, i)}
                  onAuxClick={(e) => {
                    if (e.button === 1) void closeTab(t.id);
                  }}
                  title={t.title}
                >
                  <Icon name={mod.icon} size={14} />
                  <span className="tab-title">{t.title}</span>
                  {t.dirty ? <span className="tab-dirty" aria-label="unsaved changes" role="img" /> : null}
                </button>
                <button type="button" className="tab-close" aria-label={`Close ${t.title}`} onClick={() => void closeTab(t.id)}>
                  <Icon name="close" size={13} />
                </button>
              </div>
            );
          })}
        </nav>
        {banner ? <div className="banner">{banner}</div> : null}
        <main className="panels" id="main" tabIndex={-1}>
          {tabs.map((t) => (
            <Panel key={t.id} tab={t} active={t.id === activeId} api={apiFor(t, t.id === activeId)} />
          ))}
        </main>
      </div>

      <footer className="statusbar">
        <span className="status-item">
          <span className="status-dot" aria-hidden="true" /> Local only · 127.0.0.1
        </span>
        <span className="status-item hide-sm">{activeModule.title}</span>
        <span className="spacer" />
        <span className="status-item hide-sm">Signs out after {status.idleTimeoutMinutes} min idle</span>
        <span className="status-item">{status.user?.role ?? 'owner'}</span>
        <span className="status-item hide-sm">{formatDate(todayIso())}</span>
      </footer>
      <Toaster />
      {confirmDialog}
      {paletteOpen ? <CommandPalette onClose={closePalette} onNavigate={paletteNavigate} /> : null}
    </div>
  );
}
