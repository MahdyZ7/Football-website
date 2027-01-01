import React from 'react';
import { Registrant } from '../../types/user';

export const registrantLabel = (registrant?: Registrant | null) =>
  registrant?.name || registrant?.email || 'Unknown';

/** Shows which account registered a player */
const RegisteredBy: React.FC<{ registrant?: Registrant | null }> = ({ registrant }) => (
  <span style={{ color: registrant ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
    {registrantLabel(registrant)}
    {registrant?.name && registrant.email && (
      <span className="block text-xs break-all" style={{ color: 'var(--text-secondary)' }}>
        {registrant.email}
      </span>
    )}
  </span>
);

export default RegisteredBy;
