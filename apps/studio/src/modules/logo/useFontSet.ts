// Loads the logo font outlines on first use (a separate chunk of about 300 KB).
import { useEffect, useState } from 'react';
import { errorMessage } from '../../api.ts';
import type { FontSet } from '../../../shared/logo/mark.ts';
import { loadFontSet } from './exporting.ts';

export function useFontSet(): { set: FontSet | null; error: string } {
  const [set, setSet] = useState<FontSet | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    loadFontSet().then(
      (s) => live && setSet(s),
      (e: unknown) => live && setError(errorMessage(e))
    );
    return () => {
      live = false;
    };
  }, []);
  return { set, error };
}
