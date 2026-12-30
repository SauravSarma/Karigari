import type { User } from 'firebase/auth';
import type { AppRoute } from '../lib/types.ts';

interface FooterProps {
  user: User | null;
  isAdmin: boolean;
  onNavigate: (next: AppRoute) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function Footer({ user, isAdmin, onNavigate, onSignIn, onSignOut }: FooterProps) {
  return (
    <footer className="mt-24 bg-obsidian text-champagne border-t border-brass/30">
      <div className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
        {/* Subtle brass jaali hairline motif */}
        <div className="flex items-center gap-4 mb-14" aria-hidden="true">
          <div className="h-px flex-1 bg-brass/20" />
          <svg
            viewBox="0 0 36 14"
            className="w-9 h-3.5 text-brass/80 shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M18 1L24 7L18 13L12 7L18 1Z"
              stroke="currentColor"
              strokeWidth="0.9"
            />
            <path
              d="M7 4.5L9.5 7L7 9.5L4.5 7L7 4.5Z"
              stroke="currentColor"
              strokeWidth="0.8"
            />
            <path
              d="M29 4.5L31.5 7L29 9.5L26.5 7L29 4.5Z"
              stroke="currentColor"
              strokeWidth="0.8"
            />
            <circle cx="18" cy="7" r="1.3" fill="currentColor" />
          </svg>
          <div className="h-px flex-1 bg-brass/20" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 lg:gap-10">
          {/* Column 1: House Identity */}
          <div className="md:col-span-4 lg:pr-6">
            <div className="flex items-baseline gap-3">
              <p className="font-display text-5xl font-medium tracking-[0.02em] text-champagne leading-none">
                Karigari
              </p>
              <span className="text-sm text-brass tracking-wide" lang="hi">
                कारीगरी
              </span>
            </div>
            <p className="text-[11px] tracking-[0.08em] text-brass/80 mt-3">
              Heirloom Indian Handcraft &middot; Direct from Karkhanas
            </p>
            <p className="text-sm text-sand/90 leading-[1.75] mt-5 max-w-sm">
              A quiet house uniting living craft lineages across Rajasthan,
              Gujarat, Assam, and Uttar Pradesh with contemporary interiors.
            </p>
            <ul className="mt-6 pt-5 border-t border-brass/20 space-y-2 text-xs text-sand/80">
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="w-1 h-1 rotate-45 bg-brass/80 shrink-0" />
                <span>Complimentary insured shipping above &#8377;25,000</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="w-1 h-1 rotate-45 bg-brass/80 shrink-0" />
                <span>Secure INR checkout powered by Stripe</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span aria-hidden="true" className="w-1 h-1 rotate-45 bg-brass/80 shrink-0" />
                <span>True-scale 3D &amp; AR room previews</span>
              </li>
            </ul>
          </div>

          {/* Column 2: Navigation */}
          <div className="md:col-span-2">
            <p className="text-[11px] font-medium tracking-[0.08em] text-brass mb-5">
              Explore
            </p>
            <ul className="space-y-3 text-sm text-sand/90">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'shop' })}
                  className="hover:text-champagne transition-colors cursor-pointer"
                >
                  Shop Collection
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'makers' })}
                  className="hover:text-champagne transition-colors cursor-pointer"
                >
                  Master Karkhanas
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'ar' })}
                  className="hover:text-champagne transition-colors cursor-pointer"
                >
                  AR Room Studio
                </button>
              </li>
              {isAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'inventory' })}
                    className="hover:text-champagne transition-colors cursor-pointer text-brass"
                  >
                    Admin Dashboard
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Column 3: Direct Indian Karkhanas */}
          <div className="md:col-span-3">
            <p className="text-[11px] font-medium tracking-[0.08em] text-brass mb-5">
              Master Karkhanas
            </p>
            <ul className="space-y-3 text-sm text-sand/90">
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: 'marrow-kiln' })
                  }
                  className="group text-left hover:text-champagne transition-colors cursor-pointer flex items-baseline justify-between gap-3 w-full max-w-[230px]"
                >
                  <span>Kumhar Ghar</span>
                  <span className="text-[11px] text-sand/60 group-hover:text-brass/90">
                    Jaipur
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: 'sualkuchi-silk-guild' })
                  }
                  className="group text-left hover:text-champagne transition-colors cursor-pointer flex items-baseline justify-between gap-3 w-full max-w-[230px]"
                >
                  <span>Sonali Taat</span>
                  <span className="text-[11px] text-sand/60 group-hover:text-brass/90">
                    Sualkuchi
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: 'nord-loom-studio' })
                  }
                  className="group text-left hover:text-champagne transition-colors cursor-pointer flex items-baseline justify-between gap-3 w-full max-w-[230px]"
                >
                  <span>Tana Bana Guild</span>
                  <span className="text-[11px] text-sand/60 group-hover:text-brass/90">
                    Bhujodi
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: 'halstead-turnery' })
                  }
                  className="group text-left hover:text-champagne transition-colors cursor-pointer flex items-baseline justify-between gap-3 w-full max-w-[230px]"
                >
                  <span>Kashth Kala</span>
                  <span className="text-[11px] text-sand/60 group-hover:text-brass/90">
                    Saharanpur
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'makers', vendorId: 'kestrel-glassworks' })
                  }
                  className="group text-left hover:text-champagne transition-colors cursor-pointer flex items-baseline justify-between gap-3 w-full max-w-[230px]"
                >
                  <span>Shish Mahal Works</span>
                  <span className="text-[11px] text-sand/60 group-hover:text-brass/90">
                    Firozabad
                  </span>
                </button>
              </li>
            </ul>
          </div>

          {/* Column 4: Framed Collector Account Panel */}
          <div className="md:col-span-3">
            <div className="border border-brass/25 bg-champagne/[0.03] p-6 h-full flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-medium tracking-[0.08em] text-brass mb-4">
                  Collector Account
                </p>
                {user ? (
                  <div className="space-y-1.5">
                    <p className="font-display text-xl text-champagne leading-snug truncate">
                      {user.displayName || 'Collector'}
                    </p>
                    <p className="text-xs text-sand/75 truncate">{user.email}</p>
                    {isAdmin && (
                      <p className="text-[11px] text-brass pt-1">
                        Verified Administrator
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-sand/85 leading-[1.75]">
                    Sign in with Google to track your orders and publish
                    verified collector reviews.
                  </p>
                )}
              </div>

              <div className="mt-6">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut().catch(() => {});
                    }}
                    className="w-full px-4 py-2.5 border border-brass/50 text-xs font-medium tracking-[0.04em] text-champagne hover:bg-brass/15 transition-colors cursor-pointer"
                  >
                    Sign out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSignIn().catch(() => {});
                    }}
                    className="w-full px-4 py-2.5 border border-brass/70 text-xs font-medium tracking-[0.04em] text-champagne hover:bg-brass/20 transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
