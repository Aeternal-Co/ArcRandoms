'use client';

import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { CATALOG, KIT_DEFINITIONS } from '@/lib/catalog';
import type { CustomRandomizerDraft, Item, KitDefinition, KitTier, Rarity } from '@/lib/types';
import { LoadoutAudio } from '@/lib/sound';
import { isSpinMotion, shouldSkipSpins, type SpinMotion } from '@/lib/spin-motion';

type Account = {
  configured: boolean;
  authMode: 'neon' | 'github' | 'none';
  methods: { emailPassword: boolean; google: boolean; github: boolean };
  user: { id: string; name: string | null; email: string | null } | null;
};
type AppContextType = {
  items: Item[];
  kits: Record<KitTier, KitDefinition>;
  catalogLoading: boolean;
  rollRequest: { href: string; id: number } | null;
  prepareRoll: (href: string) => void;
  customRandomizer: CustomRandomizerDraft | null;
  setCustomRandomizer: (value: CustomRandomizerDraft) => void;
  customEditorRequest: number;
  editCustomRandomizer: (value: CustomRandomizerDraft) => void;
  account: Account;
  accountLoading: boolean;
  accountError: string;
  catalogNote: string;
  muted: boolean;
  spinMotion: SpinMotion;
  setSpinMotion: (value: SpinMotion) => void;
  systemReducesMotion: boolean;
  skipSpins: boolean;
  spinSettingsReady: boolean;
  toggleMute: () => void;
  unlockAudio: () => void;
  spinAudio: (count: number) => () => void;
  landedAudio: (rarity?: Rarity) => void;
  discoveryAudio: (rarities: Rarity[], reducedMotion: boolean) => () => void;
};
const AppContext = createContext<AppContextType | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>(CATALOG);
  const [kits, setKits] = useState(KIT_DEFINITIONS);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [customRandomizer, setCustomRandomizer] = useState<CustomRandomizerDraft | null>(null);
  const [customEditorRequest, setCustomEditorRequest] = useState(0);
  const editCustomRandomizer = useCallback((value: CustomRandomizerDraft) => {
    setCustomRandomizer(value);
    setCustomEditorRequest((request) => request + 1);
  }, []);
  const [rollRequest, setRollRequest] = useState<{ href: string; id: number } | null>(null);
  const [account, setAccount] = useState<Account>({
    configured: false,
    authMode: 'none',
    methods: { emailPassword: false, google: false, github: false },
    user: null,
  });
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountError, setAccountError] = useState('');
  const [catalogNote, setCatalogNote] = useState('Local development catalog');
  const [muted, setMuted] = useState(false);
  const [spinMotion, updateSpinMotion] = useState<SpinMotion>('system');
  const [systemReducesMotion, setSystemReducesMotion] = useState(false);
  const [spinSettingsReady, setSpinSettingsReady] = useState(false);
  const skipSpins = shouldSkipSpins(spinMotion, systemReducesMotion);
  const setSpinMotion = useCallback((value: SpinMotion) => {
    updateSpinMotion(value);
    document.documentElement.dataset.spinMotion = value;
    try {
      localStorage.setItem('arc-spin-motion', value);
    } catch {
      /* Storage is optional. */
    }
  }, []);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReducesMotion(media.matches);
    update();
    let preference: SpinMotion = 'system';
    try {
      const stored = localStorage.getItem('arc-spin-motion');
      if (isSpinMotion(stored)) preference = stored;
    } catch {
      /* Follow system settings when storage is blocked. */
    }
    updateSpinMotion(preference);
    document.documentElement.dataset.spinMotion = preference;
    setSpinSettingsReady(true);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const mutedRef = useRef(false);
  const audio = useRef<LoadoutAudio | null>(null);
  const unlockAudio = useCallback(() => {
    if (mutedRef.current) return;
    audio.current ??= new LoadoutAudio();
    audio.current.unlock();
  }, []);
  const spinAudio = useCallback((count: number) => audio.current?.spin(count) ?? (() => {}), []);
  const prepareRoll = useCallback(
    (href: string) => {
      unlockAudio();
      setRollRequest((previous) => ({ href, id: (previous?.id ?? 0) + 1 }));
    },
    [unlockAudio],
  );
  const landedAudio = useCallback((rarity?: Rarity) => audio.current?.landed(rarity), []);
  const discoveryAudio = useCallback(
    (rarities: Rarity[], reduced: boolean) =>
      audio.current?.reveal(rarities, reduced) ?? (() => {}),
    [],
  );
  useEffect(() => {
    try {
      const preference = localStorage.getItem('arc-muted') === 'true';
      mutedRef.current = preference;
      setMuted(preference);
      audio.current?.setMuted(preference);
    } catch {
      /* Sound stays enabled by default when browser storage is disabled. */
    }
    const abort = new AbortController();
    fetch('/api/account', { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setAccount)
      .catch(() => {
        if (!abort.signal.aborted)
          setAccountError('Account service is unavailable. Please try again shortly.');
      })
      .finally(() => setAccountLoading(false));
    fetch('/api/catalog', { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => {
        if (Array.isArray(data.items) && data.items.length) setItems(data.items);
        if (data.kits?.green && data.kits?.blue && data.kits?.pink) setKits(data.kits);
        setCatalogNote(
          data.stale
            ? 'Cached catalog · balance data may have changed'
            : data.source === 'seed' || String(data.source).includes('local')
              ? 'Local development catalog'
              : 'Cached catalog',
        );
      })
      .catch(() => {
        if (!abort.signal.aborted) setCatalogNote('Local catalog · live catalog unavailable');
      })
      .finally(() => {
        if (!abort.signal.aborted) setCatalogLoading(false);
      });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    const stopHidden = () => {
      if (document.hidden) audio.current?.stop();
    };
    document.addEventListener('visibilitychange', stopHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopHidden);
      audio.current?.dispose();
      audio.current = null;
    };
  }, []);
  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    audio.current?.setMuted(next);
    if (!next) unlockAudio();
    try {
      localStorage.setItem('arc-muted', String(next));
    } catch {
      /* The preference still works for this visit. */
    }
  }
  return (
    <AppContext.Provider
      value={{
        items,
        kits,
        catalogLoading,
        rollRequest,
        prepareRoll,
        customRandomizer,
        setCustomRandomizer,
        customEditorRequest,
        editCustomRandomizer,
        account,
        accountLoading,
        accountError,
        catalogNote,
        muted,
        spinMotion,
        setSpinMotion,
        systemReducesMotion,
        skipSpins,
        spinSettingsReady,
        toggleMute,
        unlockAudio,
        spinAudio,
        landedAudio,
        discoveryAudio,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
