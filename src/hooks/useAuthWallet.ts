import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  fetchWalletState,
  fetchWalletTransactions,
  redeemCode as redeemCodeRpc,
  type WalletProfile,
  type WalletTransaction,
} from '../services/walletService';

export function useAuthWallet() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<WalletProfile | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const requestIdRef = useRef(0);

  const refreshWallet = useCallback(async (explicitUserId?: string) => {
    if (!isSupabaseConfigured || !supabase) return;
    const reqId = ++requestIdRef.current;
    setWalletError(null);
    try {
      const [prof, txs] = await Promise.all([
        fetchWalletState(),
        fetchWalletTransactions(explicitUserId),
      ]);
      if (reqId !== requestIdRef.current) return;
      setProfile(prof);
      setTransactions(txs);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setWalletError(err instanceof Error ? err.message : 'Failed to load wallet.');
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void refreshWallet(nextUser.id).finally(() => {
          if (mounted) setLoading(false);
        });
      } else {
        requestIdRef.current += 1;
        setProfile(null);
        setTransactions([]);
        setWalletError(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [refreshWallet]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: displayName.trim() || undefined },
        },
      });
      if (error) throw new Error(error.message);
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw new Error(error.message);
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    requestIdRef.current += 1;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setUser(null);
    setProfile(null);
    setTransactions([]);
    setWalletError(null);
  }, []);

  const redeemVoucher = useCallback(
    async (code: string) => {
      const result = await redeemCodeRpc(code);
      await refreshWallet(user?.id);
      return result;
    },
    [refreshWallet, user?.id]
  );

  return {
    isConfigured: isSupabaseConfigured,
    user,
    profile,
    transactions,
    walletError,
    loading,
    refreshWallet,
    redeemVoucher,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
  };
}
