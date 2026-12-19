'use client';
import Link from 'next/link';
import { RollLink } from './roll-link';
import { useEffect, useState } from 'react';
import { Bookmark, Dice5, Pencil, Trash2, Check, X, Plus } from 'lucide-react';
import { useApp } from './app-provider';
import { savedRecordsSchema } from '@/lib/validation';
import type { SavedRecord } from '@/lib/types';

export function SavedLibrary() {
  const { account, accountLoading, accountError } = useApp();
  const [records, setRecords] = useState<SavedRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!account.user) {
      setRecords([]);
      return;
    }
    const abort = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/saved?kind=preset', { signal: abort.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Unable to load your randomizers.');
        setRecords(savedRecordsSchema.parse(body.records));
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setError(error instanceof Error ? error.message : 'Unable to load your randomizers.');
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [account.user]);
  async function mutate(record: SavedRecord, action: 'rename' | 'delete') {
    setBusy(record.id);
    setError('');
    try {
      const response = await fetch(
        `/api/saved/${encodeURIComponent(record.id)}${action === 'delete' ? '?kind=preset' : ''}`,
        {
          method: action === 'delete' ? 'DELETE' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          ...(action === 'rename' ? { body: JSON.stringify({ kind: 'preset', name }) } : {}),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'Unable to update this randomizer.');
      setRecords((current) =>
        action === 'delete'
          ? current.filter((entry) => entry.id !== record.id)
          : current.map((entry) =>
              entry.id === record.id
                ? {
                    ...entry,
                    name: body.record?.name ?? name,
                    updatedAt: body.record?.updatedAt ?? entry.updatedAt,
                  }
                : entry,
            ),
      );
      setRenaming(null);
      setDeleting(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update this randomizer.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="page-width library-page">
      <div className="page-intro">
        <div className="eyebrow muted">YOUR OWN BRAND OF RANDOM</div>
        <h1>
          My Randomizers<span className="heading-dot">.</span>
        </h1>
        <p>Keep your rules. Generate something different every raid.</p>
      </div>
      {accountError && (
        <p className="error-banner" role="alert">
          {accountError}
        </p>
      )}
      {accountLoading || loading ? (
        <div className="library-empty" role="status">
          <div className="loading-line" />
          Loading your randomizers…
        </div>
      ) : !account.user ? (
        <div className="library-empty">
          <Bookmark size={44} strokeWidth={1} />
          <h2>A place for your next favorite.</h2>
          <p>
            Sign in to save, rename, edit, and delete reusable randomizer presets. Create and roll
            every randomizer as a guest.
          </p>
          <div className="inline-actions">
            <Link className="button button-primary" href="/signin">
              Sign in to save
            </Link>
            <Link className="button button-outline" href="/custom">
              Create as a guest
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="library-toolbar">
            <p>
              {records.length} saved {records.length === 1 ? 'randomizer' : 'randomizers'}
            </p>
            <Link className="button button-outline button-small" href="/custom">
              <Plus size={16} />
              Create randomizer
            </Link>
          </div>
          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}
          {!records.length ? (
            <div className="library-empty">
              <Dice5 size={36} />
              <h2>Make your first keeper.</h2>
              <p>Create a randomizer and save its rules to roll it again anytime.</p>
              <Link href="/custom" className="button button-primary">
                Create a randomizer
              </Link>
            </div>
          ) : (
            <div className="saved-grid">
              {records.map((record) => (
                <article className="saved-card" key={record.id}>
                  <div className="saved-art">
                    <Dice5 size={46} strokeWidth={1} />
                    <span>{record.data.slots.length} configured slots</span>
                  </div>
                  {renaming === record.id ? (
                    <form
                      className="rename-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void mutate(record, 'rename');
                      }}
                    >
                      <label className="sr-only" htmlFor={`rename-${record.id}`}>
                        New name
                      </label>
                      <input
                        id={`rename-${record.id}`}
                        autoFocus
                        value={name}
                        maxLength={80}
                        onChange={(event) => setName(event.target.value)}
                      />
                      <button
                        className="icon-button"
                        disabled={!!busy || !name.trim()}
                        aria-label="Save new name"
                      >
                        <Check size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label="Cancel rename"
                        onClick={() => setRenaming(null)}
                      >
                        <X size={17} />
                      </button>
                    </form>
                  ) : (
                    <h2>{record.name}</h2>
                  )}
                  <p className="saved-date">
                    Updated{' '}
                    {new Date(record.updatedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                  {deleting === record.id ? (
                    <div className="delete-confirm">
                      <p>Delete “{record.name}” permanently?</p>
                      <button
                        className="text-button danger"
                        disabled={!!busy}
                        onClick={() => void mutate(record, 'delete')}
                      >
                        {busy ? 'Deleting…' : 'Delete'}
                      </button>
                      <button className="text-button" onClick={() => setDeleting(null)}>
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <div className="saved-actions">
                      <RollLink
                        href={`/custom/roll?id=${encodeURIComponent(record.id)}`}
                        className="button button-small button-outline"
                      >
                        <Dice5 size={14} />
                        Roll randomizer
                      </RollLink>
                      <Link
                        href={`/custom?edit=${encodeURIComponent(record.id)}`}
                        className="button button-small button-outline"
                      >
                        <Pencil size={14} />
                        Edit
                      </Link>
                      <button
                        className="icon-button"
                        aria-label={`Rename ${record.name}`}
                        onClick={() => {
                          setRenaming(record.id);
                          setName(record.name);
                        }}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button danger"
                        aria-label={`Delete ${record.name}`}
                        onClick={() => setDeleting(record.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
