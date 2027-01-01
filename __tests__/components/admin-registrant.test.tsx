/**
 * Admin screens show who registered each player
 * @jest-environment jsdom
 */

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AdminUserManagement from '@/components/admin/AdminUserManagement';
import AdminBannedUsers from '@/components/admin/AdminBannedUsers';

const mockRegistrant = { name: 'Rana Registrant', email: 'rana@example.com' };
const mockMutation = { mutate: () => {}, isPending: false };
const mockBan = { mutate: jest.fn(), isPending: false };

jest.mock('@/hooks/useQueries', () => ({
  useUsers: () => ({
    data: [
      { name: 'Friend', intra: 'friend', verified: true, created_at: '2026-01-01', registered_by: mockRegistrant },
      { name: 'Legacy', intra: 'legacy', verified: true, created_at: '2026-01-01', registered_by: null },
    ],
  }),
  useAdminBanned: () => ({
    data: [{
      name: 'Friend', intra: 'friend', reason: 'No Show', banned_at: '2026-01-01',
      banned_until: '2026-02-01', registered_by: mockRegistrant,
    }],
  }),
  useAdminDeleteUser: () => mockMutation,
  useVerifyUser: () => mockMutation,
  useBanUser: () => mockBan,
  useUnbanUser: () => mockMutation,
}));
jest.mock('@/contexts/SiteConfigContext', () => ({
  useConfig: () => ({ config: jest.requireActual('@/lib/config/defaults').DEFAULT_CONFIG }),
}));

// Each list renders a desktop table and mobile cards
describe('Registered by', () => {
  it('appears in the player list and the ban dialog', () => {
    render(<AdminUserManagement />);
    expect(screen.getAllByText('Rana Registrant')).toHaveLength(2);
    expect(screen.getAllByText('Unknown')).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('button', { name: 'Ban' })[0]);
    expect(screen.getAllByText('Rana Registrant')).toHaveLength(3);
  });

  it.each([false, true])('sends the "also ban" choice: %s', (alsoBan) => {
    render(<AdminUserManagement />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ban' })[0]);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'No Show without notice' } });
    if (alsoBan) fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Ban User' }));

    expect(mockBan.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'friend', banRegistrant: alsoBan }),
      expect.anything()
    );
  });

  it('appears in the banned list', () => {
    render(<AdminBannedUsers />);
    expect(screen.getAllByText('Rana Registrant')).toHaveLength(2);
    expect(screen.getAllByText('rana@example.com')).toHaveLength(2);
  });
});
