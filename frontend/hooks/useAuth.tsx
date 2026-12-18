import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { apiRequest } from '../services/api';
import { getFrontendEnv } from '../services/env';
import { getSupabaseClient } from '../services/supabase';
import { UserProfile } from '../types';

interface AuthContextValue {
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  envConfigured: boolean;
  missingEnvKeys: string[];
  signIn: (email: string, password: string, expectedRole?: 'student' | 'admin') => Promise<UserProfile>;
  signUp: (params: { email: string; password: string; fullName: string; phone?: string }) => Promise<string>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const env = getFrontendEnv();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadBackendProfile = useCallback(async () => {
    try {
      const me = await apiRequest<UserProfile>('/api/auth/me');
      setProfile(me);
      return me;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!env.isConfigured) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session ?? null);
      if (data.session) {
        await loadBackendProfile();
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession ?? null);
      if (nextSession) {
        await loadBackendProfile();
      } else {
        setProfile(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [env.isConfigured, loadBackendProfile]);

  const signIn = async (email: string, password: string, expectedRole?: 'student' | 'admin') => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) {
      throw new Error(error?.message || 'Invalid credentials');
    }
    setSession(data.session);
    const me = await apiRequest<UserProfile>('/api/auth/me');
    if (expectedRole && me.role !== expectedRole) {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      throw new Error(
        expectedRole === 'admin'
          ? 'This account does not have Administrator privileges.'
          : 'Please sign in via the Admin Login portal.',
      );
    }
    setProfile(me);
    return me;
  };

  const signUp = async (params: { email: string; password: string; fullName: string; phone?: string }) => {
    const res = await apiRequest<{ email: string; message: string }>('/api/auth/register', {
      method: 'POST',
      requireAuth: false,
      body: {
        email: params.email.trim(),
        password: params.password,
        full_name: params.fullName.trim(),
        phone: params.phone?.trim() || undefined,
      },
    });
    return res.message;
  };

  const signOut = async () => {
    await getSupabaseClient().auth.signOut();
    setSession(null);
    setProfile(null);
  };

  const sendPasswordReset = async (email: string) => {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email.trim());
    if (error) throw new Error(error.message);
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await getSupabaseClient().auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  };

  const refreshProfile = async () => {
    if (session) {
      await loadBackendProfile();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        envConfigured: env.isConfigured,
        missingEnvKeys: env.missingKeys,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        updatePassword,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
