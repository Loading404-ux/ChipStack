import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth as useClerkAuth, useSession as useClerkSession, useUser as useClerkUser } from '@clerk/react';
import type { User } from '@supabase/supabase-js';
import {
  createClerkSupabaseClient,
  isClerkConfigured,
  isSupabaseConfigured,
  setActiveSupabaseClient,
  supabase,
} from '../lib/supabase';
import {
  fetchWalletState,
  fetchWalletTransactions,
  redeemCode as redeemCodeRpc,
  type WalletProfile,
  type WalletTransaction,
} from '../services/walletService';

export function useAuthWallet() {
  const clerkAuth = isClerkConfigured ? useClerkAuth() : null;
  const clerkUserState = isClerkConfigured ? useClerkUser() : null;
  const clerkSessionState = isClerkConfigured ? useClerkSession() : null;

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<WalletProfile | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const requestIdRef = useRef(0);

  const refreshWallet = useCallback(
    async (
      explicitUserId?: string,
      clerkFallback?: { email?: string | null; displayName?: string | null }
    ) => {
      if (!isSupabaseConfigured || !supabase) return;
      const reqId = ++requestIdRef.current;
      setWalletError(null);
      try {
        const [prof, txs] = await Promise.all([
          fetchWalletState(explicitUserId, clerkFallback),
          fetchWalletTransactions(explicitUserId),
        ]);
        if (reqId !== requestIdRef.current) return;
        setProfile(prof);
        setTransactions(txs);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        setWalletError(err instanceof Error ? err.message : 'Failed to load wallet.');
      }
    },
    []
  );

  // Sync Clerk session into Supabase when Clerk is configured
  useEffect(() => {
    if (!isClerkConfigured || !isSupabaseConfigured || !clerkAuth || !clerkUserState) {
      return;
    }
    if (!clerkAuth.isLoaded) return;

    if (clerkAuth.isSignedIn && clerkUserState.user) {
      const clerkClient = createClerkSupabaseClient(
        async () => (await clerkSessionState?.session?.getToken()) ?? null
      );
      if (clerkClient) {
        setActiveSupabaseClient(clerkClient);
        const mappedUser = {
          id: clerkUserState.user.id,
          email: clerkUserState.user.primaryEmailAddress?.emailAddress,
        } as User;
        setUser(mappedUser);
        void refreshWallet(clerkUserState.user.id, {
          email: clerkUserState.user.primaryEmailAddress?.emailAddress ?? null,
          displayName: clerkUserState.user.fullName || clerkUserState.user.firstName || null,
        }).finally(() => setLoading(false));
      }
    } else {
      setActiveSupabaseClient(supabase);
      setUser(null);
      setProfile(null);
      setTransactions([]);
      setLoading(false);
    }
  }, [
    clerkAuth?.isLoaded,
    clerkAuth?.isSignedIn,
    clerkUserState?.user?.id,
    refreshWallet,
  ]);

  useEffect(() => {
    if (isClerkConfigured || !isSupabaseConfigured || !supabase) {
      if (!isClerkConfigured) setLoading(false);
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

  const signOut = useCallback(async () => {
    requestIdRef.current += 1;
    if (isClerkConfigured && clerkAuth) {
      await clerkAuth.signOut();
    } else if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error(error.message);
    }
    setUser(null);
    setProfile(null);
    setTransactions([]);
    setWalletError(null);
  }, [clerkAuth]);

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
    signOut,
  };
}
