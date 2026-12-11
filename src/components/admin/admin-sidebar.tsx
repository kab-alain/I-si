'use client';

import { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BellRing,
  AlertTriangle,
  Database,
  Brain,
  Settings,
  Shield,
  ScrollText,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useResizablePanel } from '@/hooks/use-resizable-panel';
import type { AdminSectionId } from './types';

export interface AdminSidebarBadges {
  pendingAnalysts: number;
  pendingSubscribers: number;
  pendingAlerts: number;
  failedDeliveries: number;
}

interface AdminSidebarProps {
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  badges: AdminSidebarBadges;
}

interface NavGroup {
  label: string;
  items: Array<{
    id: AdminSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: (b: AdminSidebarBadges) => number;
    badgeTone?: 'amber' | 'red';
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Command',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      {
        id: 'users',
        label: 'Users & Access',
        icon: Users,
        badgeCount: (b) => b.pendingAnalysts,
        badgeTone: 'amber',
      },
      {
        id: 'subscribers',
        label: 'Subscribers & Outreach',
        icon: BellRing,
        badgeCount: (b) => b.pendingSubscribers,
        badgeTone: 'amber',
      },
      {
        id: 'alerts',
        label: 'Alerts & Dispatch',
        icon: AlertTriangle,
        badgeCount: (b) => b.pendingAlerts,
        badgeTone: 'amber',
      },
    ],
  },
  {
    label: 'Maintenance',
    items: [
      { id: 'models', label: 'AI / ML Models', icon: Brain },
      { id: 'data', label: 'Data & Analyses', icon: Database },
      { id: 'config', label: 'System Configuration', icon: Settings },
      {
        id: 'security',
        label: 'Security & Sessions',
        icon: Shield,
        badgeCount: (b) => b.failedDeliveries,
        badgeTone: 'red',
      },
      { id: 'audit', label: 'Audit Logs', icon: ScrollText },
    ],
  },
];

export const ADMIN_SECTION_TITLES: Record<AdminSectionId, { title: string; subtitle: string }> = {
  overview: {
    title: 'Admin Overview',
    subtitle: 'Platform health, key operational metrics, and pending administrative actions.',
  },
  users: {
    title: 'Users & Access Control',
    subtitle: 'Create, search, edit all account details, approve analysts, revoke sessions, or delete accounts.',
  },
  subscribers: {
    title: 'Subscribers & Outreach',
    subtitle: 'Manage email alert subscriptions, manual verification, cadence, and delivery history.',
  },
  alerts: {
    title: 'Alerts & Notification Dispatch',
    subtitle: 'Review candidate environmental alerts, scan all 30 Rwanda districts, and dispatch analyst-approved advisories.',
  },
  models: {
    title: 'AI / ML Models & Calibration',
    subtitle: 'Compare Ridge, GBDT, and Random Forest benchmarks, switch the active model, or retrain live across 10 Rwanda districts.',
  },
  data: {
    title: 'Data, Analyses & Cache',
    subtitle: 'Monitor PostgreSQL table footprint, inspect environmental analyses, prune old records, and clear browser cache.',
  },
  config: {
    title: 'System Configuration',
    subtitle: 'Configure flood/drought thresholds, data freshness limits, radius, and authorized external data sources.',
  },
  security: {
    title: 'Security, Sessions & Diagnostics',
    subtitle: 'Inspect active sessions, clear rate-limit lockouts, verify service integrations, and send test emails.',
  },
  audit: {
    title: 'Audit Logs',
    subtitle: 'Full-width audit trail of authentication, account edits, governance actions, and maintenance operations.',
  },
};

export function AdminSidebar({ activeSection, onSelectSection, badges }: AdminSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { width, isResizing, startResize, handleKeyDown, resetWidth, minWidth, maxWidth } =
    useResizablePanel({
      edge: 'right',
      storageKey: 'isi-admin-sidebar-width',
      defaultWidth: 252,
      minWidth: 204,
      maxWidth: 330,
      viewportRatioCap: 0.35,
    });

  const renderNavContent = (isCompact: boolean, closeMobile?: () => void) => (
    <div className="flex flex-col h-full">
      <div
        className={cn(
          'flex items-center border-b px-3 h-12 shrink-0',
          isCompact ? 'justify-center' : 'justify-between'
        )}
      >
        {!isCompact && (
          <div className="flex items-center gap-2 min-w-0">
            <Shield className="h-4 w-4 text-primary shrink-0" />
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
              Admin Console
            </span>
          </div>
        )}
        {!closeMobile && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setCollapsed((c) => !c)}
            title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCompact ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        )}
        {closeMobile && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={closeMobile}
            aria-label="Close admin menu"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-5" aria-label="Admin sections">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCompact && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const count = item.badgeCount ? item.badgeCount(badges) : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    if (closeMobile) closeMobile();
                  }}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    'w-full flex items-center rounded-lg text-sm font-medium transition-colors relative',
                    isCompact ? 'justify-center px-2 py-2.5' : 'justify-between px-2.5 py-2 gap-2',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCompact && <span className="truncate text-xs">{item.label}</span>}
                  </span>

                  {count > 0 && !isCompact && (
                    <Badge
                      className={cn(
                        'h-5 px-1.5 text-[10px] font-semibold shrink-0',
                        item.badgeTone === 'red'
                          ? 'bg-red-600 text-white'
                          : isActive
                            ? 'bg-primary-foreground/20 text-primary-foreground'
                            : 'bg-amber-500 text-black'
                      )}
                    >
                      {count}
                    </Badge>
                  )}
                  {count > 0 && isCompact && (
                    <span
                      className={cn(
                        'absolute top-1.5 right-1.5 h-2 w-2 rounded-full',
                        item.badgeTone === 'red' ? 'bg-red-500' : 'bg-amber-500'
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Mobile Section Trigger Bar (< md) */}
      <div className="md:hidden border-b bg-card/80 backdrop-blur px-4 py-2.5 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 px-2.5 gap-1.5 shrink-0"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-4 w-4" />
            <span className="text-xs">Menu</span>
          </Button>
          <span className="text-sm font-semibold truncate">
            {ADMIN_SECTION_TITLES[activeSection].title}
          </span>
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-card border-r shadow-xl h-full">
            {renderNavContent(false, () => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Desktop Resizable & Collapsible Sidebar (md+) */}
      <aside
        style={{ width: collapsed ? 64 : width }}
        className={cn(
          'hidden md:flex flex-col shrink-0 border-r bg-card/50 relative select-none',
          !isResizing && 'transition-[width] duration-150'
        )}
      >
        <div className="sticky top-0 h-[calc(100vh-4rem)] overflow-hidden">
          {renderNavContent(collapsed)}
        </div>

        {!collapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize admin sidebar"
            aria-valuemin={minWidth}
            aria-valuemax={maxWidth}
            aria-valuenow={Math.round(width)}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={handleKeyDown}
            onDoubleClick={resetWidth}
            title="Drag to resize · Double-click to reset"
            className={cn(
              'absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-20 transition-colors hover:bg-primary/40',
              isResizing && 'bg-primary/60'
            )}
          />
        )}
      </aside>
    </>
  );
}
