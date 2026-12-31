import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { APP_NAME } from '../../lib/supabase';
import type { UserRole } from '../../types/database';
import { ThalikarEmblem } from '../../components/newspaper/ThalikarEmblem';
import { LoadingScreen } from '../../components/ui/LoadingScreen';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
  };
}

function resolvePostLoginPath(role: UserRole, state: LocationState | null): string {
  const rawPath = state?.from?.pathname ?? '';
  const rawSearch = state?.from?.search ?? '';
  const safeSearch = rawSearch.startsWith('?') ? rawSearch : '';

  if (rawPath.startsWith('/admin')) {
    return role === 'manager' || role === 'super_admin'
      ? `${rawPath}${safeSearch}`
      : '/cms';
  }

  if (rawPath.startsWith('/cms')) {
    return `${rawPath}${safeSearch}`;
  }

  return '/cms';
}

export function LoginPage() {
  const {
    user,
    profile,
    loading,
    profileError,
    isConfigured,
    configError,
    signIn,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LocationState | null) ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (loading) {
    return <LoadingScreen message="အကောင့်အခြေအနေ စစ်ဆေးနေပါသည်..." />;
  }

  if (user && profile) {
    return (
      <Navigate to={resolvePostLoginPath(profile.role, locationState)} replace />
    );
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const { error } = await signIn(email, password);
      if (error) {
        setFormError(error);
      } else {
        // Redirect happens automatically once AuthContext loads user_roles
        navigate('/cms', { replace: true, state: locationState });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="paper-sheet w-full max-w-md p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="flex items-center justify-between text-[11px] font-ui text-ink-muted pb-2 border-b border-rule mb-4">
            <span>ဝန်ထမ်းဝင်ပေါက်</span>
            <span>CMS & စီမံခန့်ခွဲမှု</span>
          </div>

          <ThalikarEmblem className="w-20 h-20 mx-auto text-crimson mb-3" />
          <h1 className="text-3xl font-bold text-ink tracking-wide">
            {APP_NAME}
          </h1>
          <p className="text-xs font-ui text-ink-muted mt-1.5">
            သတင်းစာထုတ်ဝေမှုနှင့် ကြော်ငြာငွေစာရင်း စီမံခန့်ခွဲမှုစနစ်
          </p>
          <div className="rule-double mt-4" />
        </div>

        {!isConfigured && (
          <div className="mb-4 p-3 border border-crimson bg-crimson-soft text-crimson text-xs font-ui flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{configError}</span>
          </div>
        )}

        {user && !profile && (
          <div className="mb-5 p-4 border border-crimson bg-crimson-soft text-sm font-ui">
            <p className="font-bold text-crimson mb-1">
              Role မသတ်မှတ်ရသေးသော အကောင့်ဖြင့် ဝင်ထားပါသည်
            </p>
            <p className="text-xs text-ink-muted mb-3">
              {user.email} — {profileError ?? 'user_roles ဇယားကို စစ်ဆေးပါ။'}
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              className="vintage-btn-secondary !py-1.5 !px-3 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>အကောင့်မှ ထွက်မည်</span>
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-bold font-ui text-ink mb-1.5"
            >
              အီးမေးလ်
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              disabled={!isConfigured || submitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="editor@example.com"
              className="vintage-input"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-bold font-ui text-ink mb-1.5"
            >
              စကားဝှက်
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                disabled={!isConfigured || submitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="vintage-input pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-faint hover:text-ink"
                aria-label={showPassword ? 'စကားဝှက် ဝှက်မည်' : 'စကားဝှက် ပြမည်'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {formError && (
            <div className="p-3 border border-crimson/50 bg-crimson-soft text-crimson text-xs font-ui flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!isConfigured || submitting}
            className="vintage-btn-primary w-full !py-2.5"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>{submitting ? 'ဝင်ရောက်နေပါသည်...' : 'ဝင်ရောက်မည်'}</span>
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-rule text-center">
          <Link
            to="/today"
            className="text-xs font-bold font-ui text-ink-muted hover:text-crimson underline underline-offset-4"
          >
            စာဖတ်သူ သတင်းစာ မျက်နှာပြင်သို့ (/today)
          </Link>
        </div>
      </div>
    </div>
  );
}