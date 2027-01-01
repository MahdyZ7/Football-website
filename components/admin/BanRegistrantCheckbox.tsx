import React from 'react';
import { Registrant } from '../../types/user';
import { registrantLabel } from './RegisteredBy';

interface BanRegistrantCheckboxProps {
  registrant?: Registrant | null;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Opt-in to also ban the account that registered a player. Hidden when that account is unknown. */
const BanRegistrantCheckbox: React.FC<BanRegistrantCheckboxProps> = ({ registrant, checked, onChange }) => {
  if (!registrant) return null;

  return (
    <label className="flex items-start gap-3 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-5 h-5 rounded accent-ft-primary"
      />
      <span>
        Also ban {registrantLabel(registrant)}, who registered this player
        <span className="block text-sm" style={{ color: 'var(--text-secondary)' }}>
          Only for registrations made in bad faith. They won&apos;t be able to register anyone until the ban ends.
        </span>
      </span>
    </label>
  );
};

export default BanRegistrantCheckbox;
