import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  LogOut,
  Menu,
  Newspaper,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { APP_NAME } from '../../lib/supabase';
import { ROLE_LABELS } from '../../lib/formatters';
import { ThalikarEmblem } from '../newspaper/ThalikarEmblem';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AppShell({ title, subtitle, children }: AppShellProps) {
  const { user, profile, isManager, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
      setSignOutOpen(false);
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 px-3 py-2 text-sm font-bold font-ui border transition-colors ${
      isActive
        ? 'bg-crimson text-parchment-light border-crimson-dark'
        : 'bg-parchment-light text-ink border-rule hover:border-ink hover:bg-parchment-dark'
    }`;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-parchment border-b-2 border-ink shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-4">
            <Link to="/cms" className="flex items-center gap-2.5 shrink-0">
              <ThalikarEmblem className="w-10 h-10 text-crimson" />
              <div className="leading-tight">
                <p className="text-lg font-bold text-ink tracking-wide">
                  {APP_NAME}
                </p>
                <p className="text-[11px] font-ui text-ink-muted">
                  Manual Publish • Issue Credit
                </p>
              </div>
            </Link>

            {/* Desktop navigation */}
            <nav className="hidden md:flex items-center gap-2">
              <NavLink to="/cms" className={navLinkClass}>
                <Newspaper className="w-4 h-4" />
                <span>ထုတ်ဝေမှု CMS</span>
              </NavLink>

              {isManager && (
                <NavLink to="/admin" className={navLinkClass}>
                  <Shield className="w-4 h-4" />
                  <span>စီမံခန့်ခွဲမှု & ကြော်ငြာ</span>
                </NavLink>
              )}

              <Link
                to="/today"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-bold font-ui border border-rule bg-parchment text-ink-muted hover:text-ink hover:border-ink transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>စာဖတ်သူမြင်ကွင်း</span>
              </Link>
            </nav>

            {/* Desktop user info & sign out */}
            <div className="hidden md:flex items-center gap-3">
              <div className="text-right leading-tight">
                <p className="text-xs font-bold font-ui text-ink">
                  {profile?.display_name || user?.email}
                </p>
                {profile && (
                  <p className="text-[11px] font-ui text-crimson font-bold">
                    {ROLE_LABELS[profile.role]}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSignOutOpen(true)}
                className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ထွက်မည်</span>
              </button>
            </div>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="md:hidden p-2 border border-rule bg-parchment-light text-ink"
              aria-label="မီနူး ဖွင့်/ပိတ်"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Mobile drawer */}
          {menuOpen && (
            <div className="md:hidden pb-4 pt-2 border-t border-rule space-y-2">
              <div className="px-2 py-2 bg-parchment-light border border-rule text-xs font-ui">
                <p className="font-bold text-ink">
                  {profile?.display_name || user?.email}
                </p>
                {profile && (
                  <p className="text-crimson font-bold mt-0.5">
                    {ROLE_LABELS[profile.role]}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <NavLink
                  to="/cms"
                  className={navLinkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  <Newspaper className="w-4 h-4" />
                  <span>ထုတ်ဝေမှု CMS</span>
                </NavLink>

                {isManager && (
                  <NavLink
                    to="/admin"
                    className={navLinkClass}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Shield className="w-4 h-4" />
                    <span>စီမံခန့်ခွဲမှု & ကြော်ငြာ</span>
                  </NavLink>
                )}

                <Link
                  to="/today"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-bold font-ui border border-rule bg-parchment text-ink-muted"
                  onClick={() => setMenuOpen(false)}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>စာဖတ်သူမြင်ကွင်း</span>
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setSignOutOpen(true);
                  }}
                  className="vintage-btn-secondary w-full"
                >
                  <LogOut className="w-4 h-4" />
                  <span>အကောင့်မှ ထွက်မည်</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <div className="mb-6 pb-4 rule-double-b flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-ink">{title}</h1>
            {subtitle && (
              <p className="text-sm font-ui text-ink-muted mt-1">{subtitle}</p>
            )}
          </div>
          <span className="vintage-stamp self-start sm:self-auto">
            Manual Publish စနစ်
          </span>
        </div>

        {children}
      </main>

      <footer className="border-t border-rule bg-parchment-dark/60 py-3 px-4 text-center text-xs font-ui text-ink-muted">
        {APP_NAME} • စီမံခန့်ခွဲမှုနှင့် ထုတ်ဝေမှုစနစ် (thalikar-daily)
      </footer>

      <ConfirmDialog
        open={signOutOpen}
        title="အကောင့်မှ ထွက်မည်လား?"
        description="မသိမ်းရသေးသော စာစောင်ပြင်ဆင်မှုများ ရှိပါက အရင် Save လုပ်ထားပေးပါ။"
        confirmLabel="အကောင့်မှ ထွက်မည်"
        variant="danger"
        busy={signingOut}
        onConfirm={() => void handleConfirmSignOut()}
        onCancel={() => setSignOutOpen(false)}
      />
    </div>
  );
}