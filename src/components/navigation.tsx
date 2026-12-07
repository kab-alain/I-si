'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Map, BarChart3, Info, Home, Bot, Bell, Users, Shield, LogIn, UserPlus, LogOut, User as UserIcon, Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { LiveLocation } from './live-location';
import { useAuthStore } from '@/lib/store/auth-store';
import { AuthModal } from './auth-modal';
import { Badge } from '@/components/ui/badge';
import { useEffect, useState } from 'react';

const baseNavigation = [
  { name: 'Home', href: '/', icon: Home },
  { name: 'Map', href: '/map', icon: Map },
  { name: 'AI Chat', href: '/ai-chat', icon: Bot },
  { name: 'Insights', href: '/insights', icon: BarChart3 },
  { name: 'Community', href: '/community', icon: Users },
  { name: 'References', href: '/references', icon: Info },
];

export function Navigation() {
  const pathname = usePathname();
  const { user, isAuthenticated, setAuthModalOpen, setAuthModalTab, logout } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Determine active navigation links based on role
  const navigation = baseNavigation.filter((item) => {
    if (item.href === '/insights') {
      if (mounted && isAuthenticated && user?.role === 'public_user') {
        return false;
      }
    }
    return true;
  });
  if (mounted && isAuthenticated && user?.role === 'admin') {
    navigation.push({ name: 'Admin', href: '/admin', icon: Shield });
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return <Badge className="bg-red-500 hover:bg-red-600 text-white border-none font-bold text-xs uppercase px-2 py-0.5">Admin</Badge>;
      case 'analyst':
        return <Badge className="bg-indigo-500 hover:bg-indigo-600 text-white border-none font-semibold text-xs capitalize px-2 py-0.5">Analyst</Badge>;
      default:
        return <Badge variant="outline" className="text-muted-foreground border-muted font-medium text-xs capitalize px-2 py-0.5">Public</Badge>;
    }
  };

  return (
    <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-screen-2xl mx-auto px-4">
        <div className="flex h-16 items-center justify-between gap-2">
          <div className="flex items-center space-x-4 xl:space-x-6 min-w-0">
            <Link href="/" className="flex items-center space-x-2 shrink-0">
              <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                <span className="text-primary-foreground font-bold text-sm">I</span>
              </div>
              <span className="font-bold text-xl whitespace-nowrap">I-si</span>
            </Link>

            <div className="hidden lg:flex items-center space-x-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.name} href={item.href} className="shrink-0">
                    <Button
                      variant={pathname === item.href ? 'default' : 'ghost'}
                      size="sm"
                      className={cn(
                        'flex items-center space-x-1.5 whitespace-nowrap px-2.5',
                        pathname === item.href && 'bg-primary text-primary-foreground'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.name}</span>
                    </Button>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="hidden 2xl:flex items-center shrink-0">
            <LiveLocation />
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            <Link href="/notifications" className="shrink-0">
              <Button
                variant={pathname === '/notifications' ? 'default' : 'outline'}
                size="sm"
                className="flex items-center space-x-2 whitespace-nowrap"
              >
                <Bell className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Get Alerts</span>
              </Button>
            </Link>
            <ThemeToggle />

            {/* AUTHENTICATION SESSION TRIGGER CONTROLS - DESKTOP */}
            {mounted && isAuthenticated && user ? (
              <div className="hidden sm:flex items-center gap-2 border-l pl-3 ml-1 shrink-0">
                <div className="flex flex-col items-end mr-1">
                  <span className="text-xs font-semibold max-w-[120px] truncate">{user.name}</span>
                  {getRoleBadge(user.role)}
                </div>
                <Button
                  onClick={logout}
                  variant="ghost"
                  size="icon"
                  title="Log Out"
                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              mounted && (
                <div className="hidden sm:flex items-center gap-1.5 border-l pl-3 ml-1 shrink-0">
                  <Button
                    onClick={() => {
                      setAuthModalTab('login');
                      setAuthModalOpen(true);
                    }}
                    variant="ghost"
                    size="sm"
                    className="text-xs gap-1.5 px-2 whitespace-nowrap"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Log In</span>
                  </Button>
                  <Button
                    onClick={() => {
                      setAuthModalTab('signup');
                      setAuthModalOpen(true);
                    }}
                    size="sm"
                    className="text-xs gap-1.5 px-3 whitespace-nowrap"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Sign Up</span>
                  </Button>
                </div>
              )
            )}

            {/* Mobile & Tablet Hamburger Menu Toggle Button */}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden text-foreground ml-1"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t bg-background/95 backdrop-blur px-4 pt-3 pb-6 space-y-3">
          <div className="flex flex-col space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </div>

          {/* Mobile Live Location widget */}
          <div className="pt-2 border-t">
            <LiveLocation />
          </div>

          {/* Mobile Authentication status and actions */}
          {mounted && isAuthenticated && user ? (
            <div className="pt-2 border-t flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <UserIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium truncate max-w-[140px]">{user.name}</span>
                {getRoleBadge(user.role)}
              </div>
              <Button
                onClick={() => {
                  logout();
                  setMobileMenuOpen(false);
                }}
                variant="outline"
                size="sm"
                className="text-xs text-destructive hover:bg-destructive/10"
              >
                <LogOut className="h-3.5 w-3.5 mr-1" />
                Log Out
              </Button>
            </div>
          ) : (
            mounted && (
              <div className="pt-2 border-t flex items-center gap-2">
                <Button
                  onClick={() => {
                    setAuthModalTab('login');
                    setAuthModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs"
                >
                  <LogIn className="h-3.5 w-3.5 mr-1" />
                  Log In
                </Button>
                <Button
                  onClick={() => {
                    setAuthModalTab('signup');
                    setAuthModalOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  size="sm"
                  className="flex-1 text-xs"
                >
                  <UserPlus className="h-3.5 w-3.5 mr-1" />
                  Sign Up
                </Button>
              </div>
            )
          )}
        </div>
      )}

      {/* Global Auth Modal portal */}
      <AuthModal />
    </nav>
  );
}
