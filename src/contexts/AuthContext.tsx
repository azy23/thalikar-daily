import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../lib/supabase';
import { translateAuthError } from '../lib/formatters';
import type { UserProfile } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  profileError: string | null;
  isConfigured: boolean;
  configError: string | null;
  isStaff: boolean;
  isManager: boolean;
  isSuperAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [sessionLoading, setSessionLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const prevUserIdRef = useRef<string | null>(null);

  const applySession = useCallback((nextSession: Session | null) => {
    const nextUser = nextSession?.user ?? null;
    const nextUserId = nextUser?.id ?? null;

    setSession(nextSession);
    setUser(nextUser);

    if (prevUserIdRef.current !== nextUserId) {
      prevUserIdRef.current = nextUserId;
      if (nextUserId) {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(true);
      } else {
        setProfile(null);
        setProfileError(null);
        setProfileLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setSessionLoading(false);
      setProfileLoading(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setProfileError(translateAuthError(error.message));
          applySession(null);
        } else {
          applySession(data.session);
        }
        setSessionLoading(false);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        const msg = err instanceof Error ? err.message : 'Session စစ်ဆေးမှု မအောင်မြင်ပါ။';
        setProfileError(translateAuthError(msg));
        applySession(null);
        setSessionLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!isMounted) return;
        applySession(nextSession);
        setSessionLoading(false);
      },
    );

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [applySession]);

  const fetchUserProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;

    const { data, error } = await supabase
      .from('user_roles')
      .select('user_id, role, display_name, created_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    return (data as UserProfile | null) ?? null;
  }, []);

  useEffect(() => {
    const userId = user?.id ?? null;
    if (!supabase || !userId) {
      return;
    }

    let cancelled = false;
    setProfileLoading(true);
    setProfileError(null);

    fetchUserProfile(userId)
      .then((loadedProfile) => {
        if (cancelled) return;
        setProfile(loadedProfile);
        if (!loadedProfile) {
          setProfileError(
            'ဤအကောင့်အတွက် user_roles ဇယားတွင် လုပ်ပိုင်ခွင့် (Role) မသတ်မှတ်ရသေးပါ။',
          );
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Role အချက်အလက် ဖတ်၍မရပါ။';
        setProfile(null);
        setProfileError(msg);
      })
      .finally(() => {
        if (cancelled) return;
        setProfileLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, fetchUserProfile]);

  const refreshProfile = useCallback(async () => {
    const userId = user?.id ?? null;
    if (!supabase || !userId) return;

    setProfileLoading(true);
    setProfileError(null);

    try {
      const loadedProfile = await fetchUserProfile(userId);
      setProfile(loadedProfile);
      if (!loadedProfile) {
        setProfileError(
          'ဤအကောင့်အတွက် user_roles ဇယားတွင် လုပ်ပိုင်ခွင့် (Role) မသတ်မှတ်ရသေးပါ။',
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Role အချက်အလက် ဖတ်၍မရပါ။';
      setProfile(null);
      setProfileError(msg);
    } finally {
      setProfileLoading(false);
    }
  }, [user?.id, fetchUserProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: supabaseConfigError ?? 'Supabase မချိတ်ဆက်ရသေးပါ။' };
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return { error: 'အီးမေးလ်နှင့် စကားဝှက် နှစ်ခုလုံး ဖြည့်သွင်းပါ။' };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      return { error: translateAuthError(error.message) };
    }

    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    applySession(null);
  }, [applySession]);

  const value = useMemo<AuthContextValue>(() => {
    const role = profile?.role ?? null;
    return {
      session,
      user,
      profile,
      loading: sessionLoading || (Boolean(user) && profileLoading),
      profileError,
      isConfigured: isSupabaseConfigured,
      configError: supabaseConfigError,
      isStaff: role !== null,
      isManager: role === 'manager' || role === 'super_admin',
      isSuperAdmin: role === 'super_admin',
      signIn,
      signOut,
      refreshProfile,
    };
  }, [
    session,
    user,
    profile,
    sessionLoading,
    profileLoading,
    profileError,
    signIn,
    signOut,
    refreshProfile,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth ကို AuthProvider အတွင်း၌သာ အသုံးပြုနိုင်ပါသည်။');
  }
  return ctx;
}