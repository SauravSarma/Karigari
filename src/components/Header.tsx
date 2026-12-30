import type { User } from 'firebase/auth';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { AppRoute } from '../lib/types.ts';

interface HeaderProps {
  route: AppRoute;
  cartCount: number;
  user: User | null;
  isAdmin: boolean;
  onNavigate: (next: AppRoute) => void;
  onOpenCart: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const PUBLIC_NAV_ITEMS: { label: string; view: AppRoute['view'] }[] = [
  { label: 'Collection', view: 'shop' },
  { label: 'Karkhanas', view: 'makers' },
  { label: 'AR Studio', view: 'ar' },
];

export function Header({
  route,
  cartCount,
  user,
  isAdmin,
  onNavigate,
  onOpenCart,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = isAdmin
    ? [...PUBLIC_NAV_ITEMS, { label: 'Admin', view: 'inventory' as const }]
    : PUBLIC_NAV_ITEMS;

  const isActive = (view: AppRoute['view']) =>
    route.view === view || (view === 'shop' && route.view === 'product');

  const handleNav = (view: AppRoute['view']) => {
    setMobileMenuOpen(false);
    if (view === 'shop') onNavigate({ view: 'shop' });
    else if (view === 'makers') onNavigate({ view: 'makers' });
    else if (view === 'ar') onNavigate({ view: 'ar' });
    else onNavigate({ view: 'inventory' });
  };

  const handleAuthAction = () => {
    setMobileMenuOpen(false);
    if (user) {
      onSignOut().catch(() => {});
    } else {
      onSignIn().catch(() => {});
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-canvas/95 border-b border-hairline">
      <div className="max-w-7xl mx-auto px-6 h-[74px] flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('shop')}
          className="font-display text-[29px] font-semibold tracking-[0.04em] text-ink whitespace-nowrap shrink-0 cursor-pointer hover:text-brass-text transition-colors leading-none"
        >
          Karigari
        </button>

        {/* Zone 2: 4 clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-9 text-[13px] font-medium tracking-[0.02em] text-ink-muted"
        >
          {navItems.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => handleNav(item.view)}
              className={`py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b ${
                isActive(item.view)
                  ? 'text-ink border-brass'
                  : 'text-ink-muted border-transparent hover:text-ink hover:border-hairline'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleAuthAction}
            title={user ? `Signed in as ${user.email || user.displayName || 'Account'}` : 'Sign in with Google'}
            className="py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border-b border-transparent text-ink-muted hover:text-ink hover:border-hairline"
          >
            {user ? 'Sign out' : 'Sign in'}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium tracking-[0.04em] text-champagne bg-accent border border-accent hover:bg-accent-hover hover:border-brass transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-champagne" aria-hidden="true" />
            <span>Bag{cartCount > 0 ? ` (${cartCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-ink hover:bg-mineral transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-hairline bg-surface px-6 py-4 flex flex-col gap-1"
        >
          {navItems.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => handleNav(item.view)}
              className={`text-left py-2.5 px-2 text-sm font-medium transition-colors cursor-pointer ${
                isActive(item.view)
                  ? 'text-ink bg-mineral'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleAuthAction}
            className="text-left py-2.5 px-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer border-t border-hairline/70 mt-1 pt-3"
          >
            {user ? `Sign out (${user.displayName || user.email || 'Account'})` : 'Sign in'}
          </button>
        </nav>
      )}
    </header>
  );
}
