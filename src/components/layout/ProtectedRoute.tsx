import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AlertTriangle, Lock, LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_LABELS } from '../../lib/formatters';
import type { UserRole } from '../../types/database';
import { LoadingScreen } from '../ui/LoadingScreen';
import { ThalikarEmblem } from '../newspaper/ThalikarEmblem';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children?: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const {
    user,
    profile,
    loading,
    profileError,
    isConfigured,
    configError,
    signOut,
    refreshProfile,
  } = useAuth();
  const location = useLocation();

  if (!isConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="paper-sheet max-w-lg w-full p-7">
          <div className="flex items-center gap-3 text-crimson mb-3">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="text-xl font-bold">Supabase ချိတ်ဆက်မှု မပြည့်စုံပါ</h1>
          </div>
          <p className="text-sm font-ui text-ink-muted leading-relaxed">
            {configError}
          </p>
          <div className="mt-5">
            <Link to="/today" className="vintage-btn-secondary">
              စာဖတ်သူ စာမျက်နှာသို့ ပြန်သွားမည်
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="paper-sheet max-w-md w-full p-7 text-center">
          <ThalikarEmblem className="w-14 h-14 mx-auto text-crimson mb-3" />
          <h1 className="text-xl font-bold text-ink mb-2">
            ဝင်ရောက်ခွင့် မသတ်မှတ်ရသေးပါ
          </h1>
          <p className="text-sm font-ui text-ink-muted mb-2">
            {user.email}
          </p>
          <p className="text-sm font-ui text-crimson bg-crimson-soft border border-crimson/30 p-3 mb-5">
            {profileError ??
              'Supabase user_roles ဇယားတွင် ဤအကောင့်အတွက် Role ထည့်သွင်းပေးပါ။'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="vintage-btn-secondary"
            >
              <RefreshCw className="w-4 h-4" />
              <span>ပြန်စစ်မည်</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="vintage-btn-primary"
            >
              <LogOut className="w-4 h-4" />
              <span>အကောင့်မှ ထွက်မည်</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="paper-sheet max-w-md w-full p-7 text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-full border-2 border-crimson flex items-center justify-center text-crimson bg-crimson-soft">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-ink mb-2">
            ဤစာမျက်နှာသို့ ဝင်ခွင့်မရှိပါ
          </h1>
          <p className="text-sm font-ui text-ink-muted leading-relaxed mb-5">
            လက်ရှိအကောင့် Role မှာ{' '}
            <strong className="text-ink">{ROLE_LABELS[profile.role]}</strong>{' '}
            ဖြစ်ပါသည်။ ကြော်ငြာငွေစာရင်းနှင့် Issue Credit စီမံမှုအပိုင်းကို
            မန်နေဂျာ သို့မဟုတ် Super Admin အကောင့်ဖြင့်သာ ဝင်ရောက်နိုင်ပါသည်။
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/cms" className="vintage-btn-dark">
              CMS သို့ ပြန်သွားမည်
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="vintage-btn-secondary"
            >
              <LogOut className="w-4 h-4" />
              <span>အကောင့်ပြောင်းဝင်မည်</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}