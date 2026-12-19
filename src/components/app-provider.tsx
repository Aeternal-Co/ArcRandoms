'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { CATALOG, KIT_DEFINITIONS } from '@/lib/catalog';
import type { Item, KitDefinition, KitTier } from '@/lib/types';

type Account = {
  configured: boolean;
  user: { id: string; name: string | null; email: string | null } | null;
};
type AppContextType = {
  items: Item[];
  kits: Record<KitTier, KitDefinition>;
  account: Account;
  accountLoading: boolean;
  accountError: string;
  catalogNote: string;
  muted: boolean;
  toggleMute: () => void;
  tone: () => void;
};
const AppContext = createContext<AppContextType | null>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Item[]>(CATALOG);
  const [kits, setKits] = useState(KIT_DEFINITIONS);
  const [account, setAccount] = useState<Account>({ configured: false, user: null });
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountError, setAccountError] = useState('');
  const [catalogNote, setCatalogNote] = useState('Local development catalog');
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    try {
      setMuted(localStorage.getItem('arc-muted') !== 'false');
    } catch {
      /* Sound stays muted if browser storage is disabled. */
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
      .catch(() => setCatalogNote('Local catalog · live catalog unavailable'));
    return () => abort.abort();
  }, []);
  function toggleMute() {
    setMuted((value) => {
      try {
        localStorage.setItem('arc-muted', String(!value));
      } catch {
        /* The preference still works for this visit. */
      }
      return !value;
    });
  }
  function tone() {
    if (muted) return;
    try {
      const audio = new AudioContext();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, audio.currentTime);
      osc.frequency.exponentialRampToValueAtTime(690, audio.currentTime + 0.09);
      gain.gain.setValueAtTime(0.035, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.19);
      osc.onended = () => void audio.close();
    } catch {
      /* Sound is optional when the browser has no audio context. */
    }
  }
  return (
    <AppContext.Provider
      value={{
        items,
        kits,
        account,
        accountLoading,
        accountError,
        catalogNote,
        muted,
        toggleMute,
        tone,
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
