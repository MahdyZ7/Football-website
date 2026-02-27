'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { SiteSettings, DEFAULT_SETTINGS } from '../../types/settings';

async function fetchSettings(): Promise<SiteSettings> {
  const res = await fetch('/api/admin/settings');
  if (!res.ok) throw new Error('Failed to fetch settings');
  return res.json();
}

async function patchSettings(updates: Partial<SiteSettings>): Promise<SiteSettings> {
  const res = await fetch('/api/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to save settings');
  }
  return res.json();
}

type ToastState = { message: string; type: 'success' | 'error' } | null;

function Toast({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  return (
    <div
      className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-lg shadow-lg text-white font-medium transition-all ${
        toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
      }`}
    >
      {toast.message}
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg shadow-md p-6 mb-6" style={{ backgroundColor: 'var(--bg-card)' }}>
      <h3 className="text-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      {children}
    </div>
  );
}

function Field({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <label className="block text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
        {label}
      </label>
      {description && (
        <p className="text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
          {description}
        </p>
      )}
      {children}
    </div>
  );
}

const inputClass =
  'w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-ft-primary';
const inputStyle = {
  backgroundColor: 'var(--bg-secondary)',
  borderColor: 'var(--border-color)',
  color: 'var(--text-primary)',
};

export default function AdminSettings() {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<ToastState>(null);

  const { data: settings = DEFAULT_SETTINGS, isLoading } = useQuery<SiteSettings>({
    queryKey: ['siteSettings'],
    queryFn: fetchSettings,
    staleTime: 1000 * 30,
  });

  const mutation = useMutation({
    mutationFn: patchSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(['siteSettings'], updated);
      queryClient.invalidateQueries({ queryKey: ['siteSettings'] });
      setToast({ message: 'Settings saved successfully', type: 'success' });
    },
    onError: (err: Error) => {
      setToast({ message: err.message || 'Failed to save', type: 'error' });
    },
  });

  // Local state mirroring settings for editing
  const [form, setForm] = useState<SiteSettings>(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = (fields: Partial<SiteSettings>) => {
    mutation.mutate(fields);
  };

  const str = (val: unknown) => String(val ?? '');
  const num = (val: unknown) => Number(val);

  if (isLoading) {
    return (
      <div className="py-8 text-center" style={{ color: 'var(--text-secondary)' }}>
        Loading settings...
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Event Details */}
      <SectionCard title="Event Details">
        <Field label="Game Time" description="When does the game start? (e.g. 21:00 for 9 PM)">
          <input
            type="text"
            className={inputClass}
            style={inputStyle}
            value={form.game_time}
            onChange={(e) => setForm((f) => ({ ...f, game_time: e.target.value }))}
            placeholder="21:00"
          />
        </Field>
        <Field label="Location" description="Where is the game played?">
          <input
            type="text"
            className={inputClass}
            style={inputStyle}
            value={form.location}
            onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
            placeholder="Outdoor Pitch 2 - Active Al Maryah Island"
          />
        </Field>
        <Field
          label="Registration Opens (Hour, UTC+4)"
          description="Hour of day registration opens on Sunday and Wednesday (0–23)"
        >
          <input
            type="number"
            className={inputClass}
            style={inputStyle}
            min={0}
            max={23}
            value={form.registration_open_hour}
            onChange={(e) =>
              setForm((f) => ({ ...f, registration_open_hour: parseInt(e.target.value) || 0 }))
            }
          />
        </Field>
        <Field
          label="Registration Closes (Hour, UTC+4)"
          description="Hour of day registration closes on Monday and Thursday (0–23)"
        >
          <input
            type="number"
            className={inputClass}
            style={inputStyle}
            min={0}
            max={23}
            value={form.registration_close_hour}
            onChange={(e) =>
              setForm((f) => ({ ...f, registration_close_hour: parseInt(e.target.value) || 0 }))
            }
          />
        </Field>
        <button
          onClick={() =>
            handleSave({
              game_time: form.game_time,
              location: form.location,
              registration_open_hour: form.registration_open_hour,
              registration_close_hour: form.registration_close_hour,
            })
          }
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Event Details'}
        </button>
      </SectionCard>

      {/* Player Limits */}
      <SectionCard title="Player Limits">
        <Field
          label="Main List Size (Guaranteed Spots)"
          description="Players up to this number are guaranteed a spot"
        >
          <input
            type="number"
            className={inputClass}
            style={inputStyle}
            min={1}
            max={100}
            value={form.main_list_size}
            onChange={(e) =>
              setForm((f) => ({ ...f, main_list_size: parseInt(e.target.value) || 1 }))
            }
          />
        </Field>
        <Field
          label="Maximum Players (Main + Waitlist)"
          description="Total capacity including the waitlist"
        >
          <input
            type="number"
            className={inputClass}
            style={inputStyle}
            min={1}
            max={200}
            value={form.max_players}
            onChange={(e) =>
              setForm((f) => ({ ...f, max_players: parseInt(e.target.value) || 1 }))
            }
          />
        </Field>
        <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
          Waitlist size: <strong style={{ color: 'var(--text-primary)' }}>{Math.max(0, form.max_players - form.main_list_size)}</strong> players
        </p>
        <button
          onClick={() => handleSave({ main_list_size: form.main_list_size, max_players: form.max_players })}
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Player Limits'}
        </button>
      </SectionCard>

      {/* Team Defaults */}
      <SectionCard title="Team Defaults">
        <Field
          label="Default Number of Teams"
          description="How many teams are created by default (2 or 3)"
        >
          <select
            className={inputClass}
            style={inputStyle}
            value={form.default_num_teams}
            onChange={(e) =>
              setForm((f) => ({ ...f, default_num_teams: parseInt(e.target.value) }))
            }
          >
            <option value={2}>2 teams</option>
            <option value={3}>3 teams</option>
          </select>
        </Field>
        <Field label="Default Team Size" description="Default number of players per team">
          <input
            type="number"
            className={inputClass}
            style={inputStyle}
            min={1}
            max={30}
            value={form.default_team_size}
            onChange={(e) =>
              setForm((f) => ({ ...f, default_team_size: parseInt(e.target.value) || 1 }))
            }
          />
        </Field>
        <button
          onClick={() =>
            handleSave({ default_num_teams: form.default_num_teams, default_team_size: form.default_team_size })
          }
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Team Defaults'}
        </button>
      </SectionCard>

      {/* Game Rules */}
      <SectionCard title="Game Rules">
        <Field
          label="Game Rules Text"
          description="This text is shown on the Rules page. Plain text or markdown."
        >
          <textarea
            className={inputClass}
            style={{ ...inputStyle, minHeight: '140px', resize: 'vertical' }}
            value={form.game_rules}
            onChange={(e) => setForm((f) => ({ ...f, game_rules: e.target.value }))}
          />
        </Field>
        <button
          onClick={() => handleSave({ game_rules: form.game_rules })}
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Game Rules'}
        </button>
      </SectionCard>

      {/* Tig Penalties */}
      <SectionCard title="Tig Ban Penalties (days)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <Field label="Cancel reservation">
            <input
              type="number"
              className={inputClass}
              style={inputStyle}
              min={0}
              value={form.tig_cancel_days}
              onChange={(e) =>
                setForm((f) => ({ ...f, tig_cancel_days: parseInt(e.target.value) || 0 }))
              }
            />
          </Field>
          <Field label="Cancel on game day (after 5 PM)">
            <input
              type="number"
              className={inputClass}
              style={inputStyle}
              min={0}
              value={form.tig_cancel_gameday_days}
              onChange={(e) =>
                setForm((f) => ({ ...f, tig_cancel_gameday_days: parseInt(e.target.value) || 0 }))
              }
            />
          </Field>
          <Field label="Late < 15 minutes">
            <input
              type="number"
              className={inputClass}
              style={inputStyle}
              min={0}
              value={form.tig_late_short_days}
              onChange={(e) =>
                setForm((f) => ({ ...f, tig_late_short_days: parseInt(e.target.value) || 0 }))
              }
            />
          </Field>
          <Field label="Late > 15 minutes">
            <input
              type="number"
              className={inputClass}
              style={inputStyle}
              min={0}
              value={form.tig_late_long_days}
              onChange={(e) =>
                setForm((f) => ({ ...f, tig_late_long_days: parseInt(e.target.value) || 0 }))
              }
            />
          </Field>
          <Field label="No Show">
            <input
              type="number"
              className={inputClass}
              style={inputStyle}
              min={0}
              value={form.tig_noshow_days}
              onChange={(e) =>
                setForm((f) => ({ ...f, tig_noshow_days: parseInt(e.target.value) || 0 }))
              }
            />
          </Field>
        </div>
        <button
          onClick={() =>
            handleSave({
              tig_cancel_days: form.tig_cancel_days,
              tig_cancel_gameday_days: form.tig_cancel_gameday_days,
              tig_late_short_days: form.tig_late_short_days,
              tig_late_long_days: form.tig_late_long_days,
              tig_noshow_days: form.tig_noshow_days,
            })
          }
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Tig Penalties'}
        </button>
      </SectionCard>

      {/* Announcement */}
      <SectionCard title="Announcement / Important Update">
        <Field
          label="Announcement Text"
          description="This message will appear as a popup to users on the home page when active."
        >
          <textarea
            className={inputClass}
            style={{ ...inputStyle, minHeight: '100px', resize: 'vertical' }}
            value={form.announcement_text ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, announcement_text: e.target.value || null }))}
            placeholder="Enter announcement message here..."
          />
        </Field>
        <div className="flex items-center gap-3 mb-4">
          <input
            type="checkbox"
            id="announcement_active"
            checked={form.announcement_active}
            onChange={(e) => setForm((f) => ({ ...f, announcement_active: e.target.checked }))}
            className="w-4 h-4 accent-ft-primary"
          />
          <label htmlFor="announcement_active" className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Show announcement to users
          </label>
        </div>
        <button
          onClick={() =>
            handleSave({ announcement_text: form.announcement_text, announcement_active: form.announcement_active })
          }
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : 'Save Announcement'}
        </button>
      </SectionCard>

      {/* Registration Control */}
      <SectionCard title="Registration Control">
        <div
          className={`p-4 rounded-lg border-2 mb-4 ${
            form.registration_closed ? 'border-red-500' : 'border-green-500'
          }`}
          style={{ backgroundColor: 'var(--bg-secondary)' }}
        >
          <p className="font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
            Registration is currently:{' '}
            <span className={form.registration_closed ? 'text-red-500' : 'text-green-500'}>
              {form.registration_closed ? 'CLOSED (manually overridden)' : 'OPEN (following schedule)'}
            </span>
          </p>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Closing registration will prevent all new sign-ups regardless of the time window.
          </p>
        </div>
        <div className="flex items-center gap-3 mb-4">
          <input
            type="checkbox"
            id="registration_closed"
            checked={form.registration_closed}
            onChange={(e) => setForm((f) => ({ ...f, registration_closed: e.target.checked }))}
            className="w-4 h-4 accent-red-500"
          />
          <label htmlFor="registration_closed" className="text-sm font-semibold text-red-500">
            Close registration for this cycle
          </label>
        </div>
        <button
          onClick={() => handleSave({ registration_closed: form.registration_closed })}
          disabled={mutation.isPending}
          className="px-5 py-2 rounded-lg font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: form.registration_closed ? '#dc2626' : 'var(--ft-primary)' }}
        >
          {mutation.isPending ? 'Saving...' : form.registration_closed ? 'Confirm: Close Registration' : 'Save Registration Status'}
        </button>
      </SectionCard>
    </div>
  );
}
