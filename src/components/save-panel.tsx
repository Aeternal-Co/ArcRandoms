'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Save, Check, Download } from 'lucide-react';
import type { RandomizerPreset } from '@/lib/types';
import { savedRecordSchema } from '@/lib/validation';
import { useApp } from './app-provider';

export function SavePanel({
  data,
  initialId,
  initialName,
  onSaved,
}: {
  data: RandomizerPreset;
  initialId?: string;
  initialName?: string;
  onSaved?: (id: string, name: string) => void;
}) {
  const { account, accountLoading, accountError } = useApp();
  const [name, setName] = useState(initialName ?? 'My custom randomizer');
  const [id, setId] = useState(initialId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function save(asNew = false) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const updating = id && !asNew;
      const response = await fetch(
        updating ? `/api/saved/${encodeURIComponent(id)}` : '/api/saved',
        {
          method: updating ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'preset', name, data }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Unable to save this randomizer. Try again.');
      const saved = savedRecordSchema.parse(body.record);
      setId(saved.id);
      onSaved?.(saved.id, saved.name);
      setMessage(updating ? 'Randomizer changes saved.' : 'Saved to My Randomizers.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save this randomizer.');
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ name, kind: 'preset', data }, null, 2)], {
        type: 'application/json',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arc-randoms-randomizer.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="save-panel">
      <div className="save-panel-title">
        <Save size={18} />
        <strong>Keep this randomizer</strong>
      </div>
      {account.user ? (
        <div className="save-form">
          <label className="sr-only" htmlFor="save-preset">
            Name
          </label>
          <input
            id="save-preset"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setMessage('');
            }}
            maxLength={80}
            placeholder="Give it a name"
          />
          <button
            className="button button-primary button-small"
            disabled={busy || !name.trim() || !data.slots.length}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : id ? 'Save changes' : 'Save randomizer'}
          </button>
          {id && (
            <button
              className="text-button"
              disabled={busy || !data.slots.length}
              onClick={() => void save(true)}
            >
              Save a copy
            </button>
          )}
        </div>
      ) : (
        <p>
          {accountLoading ? (
            'Checking account…'
          ) : (
            <>
              Sign in to save and revisit your randomizer presets.{' '}
              <Link href="/signin">Sign in</Link>
            </>
          )}
        </p>
      )}
      <button
        className="text-button export-button"
        disabled={!data.slots.length}
        onClick={download}
      >
        <Download size={14} />
        Export randomizer JSON
      </button>
      {message && (
        <p className="success-message" role="status">
          <Check size={15} />
          {message} <Link href="/my-randomizers">View My Randomizers</Link>
        </p>
      )}
      {(error || accountError) && (
        <p className="error-message" role="alert">
          {error || accountError}
        </p>
      )}
    </div>
  );
}
