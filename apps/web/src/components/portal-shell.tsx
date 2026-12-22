'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Building2,
  ChevronDown,
  Home,
  Landmark,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Plane,
  Plus,
  Repeat,
  ScanText,
  Settings,
  Settings2,
  Sparkles,
  Sun,
  Tags,
  Target,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { SelectMenu } from '@kbuddy/ui-web';
import { api, queryKeys } from '../lib/api';
import { usePreference } from '../lib/use-preference';

const navigation = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/accounts', label: 'Accounts', icon: Wallet },
  { href: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { href: '/categories', label: 'Categories', icon: Tags },
  { href: '/budget', label: 'Budget', icon: PieChart },
  { href: '/goals', label: 'Goals', icon: Target },
  { href: '/trips', label: 'Trips', icon: Plane },
  { href: '/recurring', label: 'Recurring', icon: Repeat },
  { href: '/loans', label: 'Loans', icon: Landmark },
  { href: '/insights', label: 'Insights', icon: Sparkles },
  { href: '/import', label: 'Import', icon: ScanText },
  { href: '/organizations', label: 'Households', icon: Building2 },
  { href: '/members', label: 'Members', icon: UsersRound },
  { href: '/settings', label: 'Settings', icon: Settings },
];

/** Bottom-tab items on small screens — everything else lives behind "More". */
const mobileTabs = navigation.slice(0, 4);

const PortalContext = createContext({ organizationId: '', workspaceId: '', preferenceKey: '' });
export const usePortal = () => useContext(PortalContext);

export function PortalShell({
  children,
  name,
  account,
}: {
  children: ReactNode;
  name: string;
  account: string;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const preferenceKey = `kbuddy:${account}`;
  const [selectedOrg, setSelectedOrg] = usePreference(`${preferenceKey}:organization`);
  const [selectedWorkspace, setSelectedWorkspace] = usePreference(`${preferenceKey}:workspace`);
  const [theme, setTheme] = usePreference('kbuddy:theme', '');
  const organizations = useQuery({
    queryKey: queryKeys.organizations,
    queryFn: () => api.organizations.list({ pageSize: 100 }),
  });
  const organization =
    organizations.data?.items.find((org) => org.id === selectedOrg) ?? organizations.data?.items[0];
  const organizationId = organization?.id ?? '';
  const workspaces = useQuery({
    queryKey: queryKeys.workspaces(organizationId),
    queryFn: () => api.organizations.workspaces.list(organizationId),
    enabled: !!organizationId,
  });
  const workspace =
    workspaces.data?.find((item) => item.id === selectedWorkspace) ?? workspaces.data?.[0];

  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(media.matches);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  // 'system' (or a legacy empty value) follows the OS, matching the boot script in layout.tsx.
  const dark = theme === 'dark' || (theme !== 'light' && systemDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  const title =
    navigation.find((item) => pathname === item.href)?.label ??
    (pathname.startsWith('/organizations')
      ? 'Household settings'
      : pathname === '/accounts'
        ? 'Accounts'
        : pathname === '/transactions'
          ? 'Transactions'
          : pathname === '/settings'
            ? 'Profile & security'
            : pathname === '/workspace'
              ? 'Workspace settings'
              : 'KakeiBuddy');

  return (
    <PortalContext.Provider
      value={{ organizationId, workspaceId: workspace?.id ?? '', preferenceKey }}
    >
      <div className="portal-root" data-menu={menuOpen ? 'open' : 'closed'}>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <aside id="portal-navigation" className="portal-sidebar">
          <Link href="/dashboard" className="portal-brand">
            <span className="brand-mark">
              K<span />
            </span>
            KakeiBuddy<span className="brand-dot">/</span>
          </Link>
          <p className="nav-caption">WORKSPACE</p>
          <nav aria-label="Main navigation">
            {navigation.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                aria-current={pathname === href || false ? 'page' : undefined}
                className="sidebar-link"
              >
                <Icon size={19} />
                {label}
                {pathname === href && <span className="active-dot" />}
              </Link>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="ecosystem-note">
              <span className="small-label">KAKEIBO</span>
              <p>
                Needs, wants, cultural,
                <br />
                and the unexpected.
              </p>
              <Link href="/workspace">
                Manage your ledgers{' '}
                <ChevronDown size={14} style={{ transform: 'rotate(-90deg)' }} />
              </Link>
            </div>
            <Link
              className="sidebar-link"
              href="/workspace"
              aria-current={pathname === '/workspace' ? 'page' : undefined}
            >
              <Settings2 size={18} />
              Workspace settings
            </Link>
            <Link className="sidebar-account" href="/settings">
              <span className="avatar">{name.slice(0, 1).toUpperCase()}</span>
              <span>
                <strong>{name}</strong>
                <small>Personal account</small>
              </span>
              <ChevronDown size={15} />
            </Link>
            <form action="/api/session/logout" method="post" className="sidebar-logout-form">
              <button type="submit" className="sidebar-link sidebar-logout">
                <LogOut size={18} />
                Sign out
              </button>
            </form>
          </div>
        </aside>
        <div className="portal-workspace">
          <header className="portal-header">
            <Link href="/dashboard" className="mobile-brand" aria-label="KakeiBuddy Home">
              K
            </Link>
            <span className="header-title">{title}</span>
            <button
              type="button"
              className="context-trigger"
              aria-haspopup="dialog"
              onClick={() => setContextOpen(true)}
            >
              <Building2 size={16} />
              <span className="context-trigger-text">
                {organization?.name ?? 'Select organization'}
                {workspace && <small> / {workspace.name}</small>}
              </span>
              <ChevronDown size={14} />
            </button>
            <div className="header-actions">
              <button
                className="icon-button"
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={() => setTheme(dark ? 'light' : 'dark')}
              >
                {dark ? <Sun size={19} /> : <Moon size={19} />}
              </button>
              <Link
                href="/settings"
                className="avatar header-avatar"
                aria-label="Profile and security"
              >
                {name.slice(0, 1).toUpperCase()}
              </Link>
              <button
                className="icon-button mobile-menu"
                aria-label={menuOpen ? 'Close workspace menu' : 'Open workspace menu'}
                aria-expanded={menuOpen}
                aria-controls="portal-navigation mobile-workspace-menu"
                onClick={() => setMenuOpen(!menuOpen)}
              >
                {menuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </header>
          {menuOpen && (
            <div id="mobile-workspace-menu" className="mobile-context">
              <p className="small-label">ORGANIZATION & WORKSPACE</p>
              <SelectMenu
                label="Mobile organization"
                value={organizationId}
                onChange={(id) => {
                  setSelectedOrg(id);
                  setSelectedWorkspace('');
                }}
                options={
                  organizations.data?.items.map((org) => ({
                    value: org.id,
                    label: org.name,
                  })) ?? []
                }
                placeholder="Select organization"
              />
              <SelectMenu
                label="Mobile workspace"
                value={workspace?.id ?? ''}
                onChange={(id) => setSelectedWorkspace(id)}
                options={
                  workspaces.data?.map((item) => ({ value: item.id, label: item.name })) ?? []
                }
                placeholder="Select workspace"
              />
              <Link href="/organizations/new" onClick={() => setMenuOpen(false)}>
                <Plus size={16} />
                Create organization
              </Link>
            </div>
          )}
          <main id="main-content" className="portal-main">
            {children}
          </main>
          <footer className="portal-footer">
            <span>
              KakeiBuddy <span aria-hidden="true">/</span> Mindful money, together.
            </span>
          </footer>
        </div>
        {contextOpen && (
          <>
            <div
              className="portal-modal-backdrop"
              onClick={() => setContextOpen(false)}
              aria-hidden="true"
            />
            <div
              className="portal-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Organization and workspace"
            >
              <header className="portal-modal-head">
                <h2>Switch context</h2>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close"
                  onClick={() => setContextOpen(false)}
                >
                  <X size={18} />
                </button>
              </header>
              <p className="small-label">ORGANIZATION</p>
              <SelectMenu
                label="Organization"
                value={organizationId}
                disabled={!organizationId}
                onChange={(id) => {
                  setSelectedOrg(id);
                  setSelectedWorkspace('');
                }}
                options={
                  organizations.data?.items.map((org) => ({
                    value: org.id,
                    label: org.name,
                  })) ?? []
                }
                placeholder={
                  organizations.isError
                    ? 'Unable to load'
                    : organizations.isPending
                      ? 'Loading…'
                      : 'No organization yet'
                }
              />
              {organizations.isError && (
                <button className="text-link" onClick={() => void organizations.refetch()}>
                  Retry organizations
                </button>
              )}
              <p className="small-label" style={{ marginTop: 18 }}>
                WORKSPACE
              </p>
              <SelectMenu
                label="Workspace"
                value={workspace?.id ?? ''}
                disabled={!workspace}
                onChange={(id) => {
                  setSelectedWorkspace(id);
                  setContextOpen(false);
                }}
                options={
                  workspaces.data?.map((item) => ({ value: item.id, label: item.name })) ?? []
                }
                placeholder={
                  workspaces.isError
                    ? 'Unable to load workspaces'
                    : workspaces.isPending && organizationId
                      ? 'Loading workspaces…'
                      : 'No workspace selected'
                }
              />
              {workspaces.isError && (
                <button className="text-link" onClick={() => void workspaces.refetch()}>
                  Retry workspaces
                </button>
              )}
              <Link
                href="/organizations/new"
                className="portal-modal-create"
                onClick={() => setContextOpen(false)}
              >
                <Plus size={15} /> Create organization
              </Link>
            </div>
          </>
        )}
        <nav className="bottom-navigation" aria-label="Mobile navigation">
          {mobileTabs.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              <Icon size={20} />
              <span>{label}</span>
            </Link>
          ))}
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="portal-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
            <span>More</span>
          </button>
        </nav>
      </div>
    </PortalContext.Provider>
  );
}
