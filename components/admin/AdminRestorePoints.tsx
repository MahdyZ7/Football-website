'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RestorePoint } from '../../types/settings';
import { RotateCcw, Trash2, Save } from 'lucide-react';

async function fetchRestorePoints(): Promise<RestorePoint[]> {
  const res = await fetch('/api/admin/settings/restore-points');
  if (!res.ok) throw new Error('Failed to fetch restore points');
  return res.json();
}

async function createRestorePoint(label: string): Promise<RestorePoint> {
  const res = await fetch('/api/admin/settings/restore-points', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to create restore point');
  }
  return res.json();
}

async function restoreFromPoint(id: number): Promise<void> {
  const res = await fetch(`/api/admin/settings/restore-points/${id}`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to restore');
  }
}

async function deleteRestorePoint(id: number): Promise<void> {
  const res = await fetch(`/api/admin/settings/restore-points/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to delete');
  }
}

type ToastState = { message: string; type: 'success' | 'error' } | null;

function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  return (
    <div
      className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg text-white font-medium ${
        toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
      }`}
    >
      {toast.message}
    </div>
  );
}

export default function AdminRestorePoints() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<ToastState>(null);
  const [newLabel, setNewLabel] = useState('');
  const [confirmRestoreId, setConfirmRestoreId] = useState<number | null>(null);

  const { data: restorePoints = [], isLoading } = useQuery<RestorePoint[]>({
    queryKey: ['settingsRestorePoints'],
    queryFn: fetchRestorePoints,
    staleTime: 1000 * 30,
  });

  const createMutation = useMutation({
    mutationFn: createRestorePoint,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settingsRestorePoints'] });
      setNewLabel('');
      setToast({ message: 'Restore point created successfully', type: 'success' });
    },
    onError: (err: Error) => {
      setToast({ message: err.message, type: 'error' });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: restoreFromPoint,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      queryClient.invalidateQueries({ queryKey: ['settingsRestorePoints'] });
      setConfirmRestoreId(null);
      setToast({ message: 'Settings restored successfully', type: 'success' });
    },
    onError: (err: Error) => {
      setToast({ message: err.message, type: 'error' });
      setConfirmRestoreId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRestorePoint,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settingsRestorePoints'] });
      setToast({ message: 'Restore point deleted', type: 'success' });
    },
    onError: (err: Error) => {
      setToast({ message: err.message, type: 'error' });
    },
  });

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  return (
    <div className="max-w-3xl mx-auto">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Create Restore Point */}
      <div className="rounded-lg shadow-md p-6 mb-6" style={{ backgroundColor: 'var(--bg-card)' }}>
        <h3 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
          Create Restore Point
        </h3>
        <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
          Save a snapshot of the current settings so you can roll back to it later if an admin makes
          unwanted changes.
        </p>
        <div className="flex gap-3">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="e.g. Before game day changes"
            className="flex-1 px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-ft-primary"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newLabel.trim()) createMutation.mutate(newLabel.trim());
            }}
          />
          <button
            onClick={() => createMutation.mutate(newLabel.trim())}
            disabled={!newLabel.trim() || createMutation.isPending}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: 'var(--ft-primary)' }}
          >
            <Save size={16} />
            {createMutation.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Restore Points List */}
      <div className="rounded-lg shadow-md overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
        <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--border-color)' }}>
          <h3 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Saved Restore Points ({restorePoints.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="p-6 text-center" style={{ color: 'var(--text-secondary)' }}>
            Loading restore points...
          </div>
        ) : restorePoints.length === 0 ? (
          <div className="p-6 text-center" style={{ color: 'var(--text-secondary)' }}>
            No restore points saved yet. Create one above to protect your current settings.
          </div>
        ) : (
          <ul className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
            {restorePoints.map((rp) => (
              <li key={rp.id} className="px-6 py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {rp.label}
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                      Created by <strong>{rp.created_by}</strong> on {formatDate(rp.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    {confirmRestoreId === rp.id ? (
                      <>
                        <button
                          onClick={() => restoreMutation.mutate(rp.id)}
                          disabled={restoreMutation.isPending}
                          className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white bg-orange-500 hover:bg-orange-600 disabled:opacity-50 transition-colors"
                        >
                          {restoreMutation.isPending ? 'Restoring...' : 'Confirm Restore'}
                        </button>
                        <button
                          onClick={() => setConfirmRestoreId(null)}
                          className="px-3 py-1.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-70"
                          style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setConfirmRestoreId(rp.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-orange-600 border border-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition-colors"
                      >
                        <RotateCcw size={14} />
                        Restore
                      </button>
                    )}
                    <button
                      onClick={() => deleteMutation.mutate(rp.id)}
                      disabled={deleteMutation.isPending}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-red-600 border border-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Snapshot summary */}
                <div
                  className="mt-3 p-3 rounded-lg text-xs grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                  style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}
                >
                  <span>Game: <strong style={{ color: 'var(--text-primary)' }}>{rp.snapshot.game_time}</strong></span>
                  <span>Main list: <strong style={{ color: 'var(--text-primary)' }}>{rp.snapshot.main_list_size}</strong></span>
                  <span>Max players: <strong style={{ color: 'var(--text-primary)' }}>{rp.snapshot.max_players}</strong></span>
                  <span>Teams: <strong style={{ color: 'var(--text-primary)' }}>{rp.snapshot.default_num_teams}</strong></span>
                  <span>No-show ban: <strong style={{ color: 'var(--text-primary)' }}>{rp.snapshot.tig_noshow_days}d</strong></span>
                  <span>Reg. closed: <strong style={{ color: rp.snapshot.registration_closed ? '#ef4444' : '#22c55e' }}>{rp.snapshot.registration_closed ? 'Yes' : 'No'}</strong></span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
