import { NavLink } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../auth';
import menu from '../menu.json';

interface Item {
  key: keyof typeof menu;
  to: string;
  label: string;
  icon: ReactNode;
  adminOnly?: boolean;
}

const icon = (paths: ReactNode) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {paths}
  </svg>
);

const items: Item[] = [
  { key: 'home', to: '/', label: 'Home', icon: icon(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>) },
  {
    key: 'connections',
    to: '/connections',
    label: 'Connections',
    icon: icon(<><path d="M9 17H7A5 5 0 0 1 7 7h2" /><path d="M15 7h2a5 5 0 0 1 0 10h-2" /><line x1="8" y1="12" x2="16" y2="12" /></>),
  },
  {
    key: 'campaigns',
    to: '/campaigns',
    label: 'Campaigns',
    icon: icon(<><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>),
  },
  {
    key: 'tags',
    to: '/tags',
    label: 'Tags',
    icon: icon(<><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1 0-2.83L12 2H2v10l8.59 8.59a2 2 0 0 0 2.83 0l7.17-7.18z" /><circle cx="7" cy="7" r="1.5" /></>),
  },
  {
    key: 'blocklist',
    to: '/blocklist',
    label: 'Block List',
    icon: icon(<><circle cx="12" cy="12" r="9" /><line x1="5.6" y1="5.6" x2="18.4" y2="18.4" /></>),
  },
  {
    key: 'templates',
    to: '/templates',
    label: 'Templates',
    icon: icon(<><rect x="3" y="3" width="18" height="18" rx="2" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="9" y1="21" x2="9" y2="9" /></>),
  },
  {
    key: 'inbox',
    to: '/inbox',
    label: 'Inbox',
    icon: icon(<><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.5 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.5A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.5z" /></>),
  },
  {
    key: 'status',
    to: '/status',
    label: 'Status',
    icon: icon(<><circle cx="12" cy="12" r="9" strokeDasharray="4 2.5" /><circle cx="12" cy="12" r="4" /></>),
  },
  {
    key: 'users',
    to: '/users',
    label: 'Users',
    icon: icon(<><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
    adminOnly: true, // GET /v1/users is admin-only
  },
];

export default function TopNav() {
  const { session, signOut } = useAuth();

  return (
    <nav className="floating-nav" aria-label="Primary">
      {items.filter((it) => menu[it.key] && (!it.adminOnly || session?.role === 'admin')).map((it) => (
        <NavLink
          key={it.to}
          to={it.to}
          end={it.to === '/'}
          className={({ isActive }) => `nav-bubble${isActive ? ' active' : ''}`}
          title={it.label}
        >
          <span className="nav-icon">{it.icon}</span>
          <span className="nav-label">{it.label}</span>
        </NavLink>
      ))}

      <span className="nav-divider" aria-hidden="true" />

      <button
        className="nav-bubble nav-logout"
        onClick={signOut}
        title={session ? `Sign out (${session.username})` : 'Sign out'}
      >
        <span className="nav-icon">
          {icon(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>)}
        </span>
        <span className="nav-label">Sign out</span>
      </button>
    </nav>
  );
}
