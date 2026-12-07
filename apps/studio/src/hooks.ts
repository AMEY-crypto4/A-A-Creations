// Data hooks: useApi (GET with reload on any change), catalog (price list, industries, tax context) and the
// per-tab title.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CHANGED_EVENT, errorMessage, get } from './api.ts';
import type { Pricing } from '@aa/core';
import type { ChecklistTemplate } from './types.ts';

export interface ApiState<T> {
  data: T | null;
  error: string;
  loading: boolean;
  reload: () => void;
}

/** GETs a path and reloads it whenever any change is saved anywhere in Studio. Pass null to skip. */
export function useApi<T>(path: string | null, opts: { live?: boolean } = {}): ApiState<T> {
  const live = opts.live ?? true;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!path);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    get<T>(path)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError('');
      })
      .catch((err: unknown) => {
        if (alive) setError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, tick]);

  useEffect(() => {
    if (!live) return;
    const onChange = () => setTick((n) => n + 1);
    window.addEventListener(CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CHANGED_EVENT, onChange);
  }, [live]);

  return { data, error, loading, reload };
}

export interface Catalog {
  pricing: Pricing;
  industries: Array<{ id: string; name: string }>;
  checklists: ChecklistTemplate[];
  defaultSac: string;
  tax: { gstRegistered: boolean; homeState: string; defaultRate: number };
  business: { brandName: string; ownerName: string; whatsapp: string };
}

export function useCatalog(): Catalog | null {
  return useApi<Catalog>('/api/catalog').data;
}

/** Runs fn once when value first becomes non-null (or when the key changes). For forms seeded from data. */
export function useSeed<T>(value: T | null, key: unknown, fn: (v: T) => void): void {
  const seeded = useRef<unknown>(Symbol('unseeded'));
  useEffect(() => {
    if (value === null || seeded.current === key) return;
    seeded.current = key;
    fn(value);
  });
}

// --- per-tab context: lets a page rename its tab, close itself or report unsaved changes ---

export interface TabApi {
  id: string;
  active: boolean;
  setTitle: (title: string) => void;
  setDirty: (dirty: boolean) => void;
  close: () => void;
}

export const TabContext = createContext<TabApi>({
  id: '',
  active: true,
  setTitle: () => undefined,
  setDirty: () => undefined,
  close: () => undefined
});

export function useTab(): TabApi {
  return useContext(TabContext);
}

/** Sets the tab title (and the document title while the tab is active). */
export function useTabTitle(title: string | null | undefined): void {
  const tab = useTab();
  useEffect(() => {
    if (title) tab.setTitle(title);
  }, [title, tab.setTitle]);
}
