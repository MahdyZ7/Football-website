'use client';

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

interface AnnouncementBannerProps {
  text: string;
  onClose?: () => void;
}

function hashText(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash.toString();
}

export function AnnouncementBanner({ text, onClose }: AnnouncementBannerProps) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const key = `announcement_dismissed_${hashText(text)}`;
    const wasDismissed = localStorage.getItem(key) === 'true';
    setDismissed(wasDismissed);
  }, [text]);

  const handleDismiss = () => {
    const key = `announcement_dismissed_${hashText(text)}`;
    localStorage.setItem(key, 'true');
    setDismissed(true);
    onClose?.();
  };

  if (dismissed) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="announcement-title"
    >
      <div
        className="relative max-w-lg w-full mx-4 rounded-xl shadow-2xl p-6"
        style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}
      >
        <button
          onClick={handleDismiss}
          className="absolute top-3 right-3 p-1 rounded-full hover:opacity-70 transition-opacity"
          style={{ color: 'var(--text-secondary)' }}
          aria-label="Close announcement"
        >
          <X size={20} />
        </button>
        <h2 id="announcement-title" className="text-xl font-bold mb-3 pr-6" style={{ color: 'var(--ft-primary)' }}>
          Important Update
        </h2>
        <p className="leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
          {text}
        </p>
        <button
          onClick={handleDismiss}
          className="mt-5 w-full py-2 px-4 rounded-lg font-semibold transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--ft-primary)', color: 'white' }}
        >
          Got it
        </button>
      </div>
    </div>
  );
}
