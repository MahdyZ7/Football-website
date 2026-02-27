import { useQuery } from '@tanstack/react-query';
import { SiteSettings, DEFAULT_SETTINGS } from '../types/settings';

async function fetchSettings(): Promise<SiteSettings> {
  const res = await fetch('/api/admin/settings');
  if (!res.ok) return DEFAULT_SETTINGS;
  return res.json();
}

export const useSiteSettings = () => {
  return useQuery<SiteSettings>({
    queryKey: ['siteSettings'],
    queryFn: fetchSettings,
    staleTime: 1000 * 60,
    placeholderData: DEFAULT_SETTINGS,
  });
};
