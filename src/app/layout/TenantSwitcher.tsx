import { useState } from 'react';
import { Link } from 'react-router';
import type { TenantChoice } from '../tenants';

export interface TenantSwitcherProps {
  readonly choices: readonly TenantChoice[];
  /** Where each tenant's link goes: the current area and query string for that tenant. */
  readonly hrefFor: (choice: TenantChoice) => string;
}

/** A searchable list of the tenant choices; shown only when there is more than one. */
// @spec SHELL-TENANT-008, SHELL-TENANT-009, SHELL-DEMO-008
export function TenantSwitcher({ choices, hrefFor }: TenantSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  if (choices.length < 2) return null;
  const term = search.trim().toLowerCase();
  const shown = choices.filter(
    (choice) => choice.label.toLowerCase().includes(term) || choice.tenantId.includes(term),
  );
  return (
    <div className="tenant-switcher">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        Switch tenant
      </button>
      {open && (
        <div>
          <input
            type="search"
            aria-label="Search tenants"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <ul aria-label="Tenants">
            {shown.map((choice) => (
              <li key={choice.tenantId}>
                <Link
                  to={hrefFor(choice)}
                  onClick={() => {
                    setOpen(false);
                    setSearch('');
                  }}
                >
                  {choice.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
