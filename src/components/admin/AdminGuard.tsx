import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { AdminLoginPage } from './AdminLoginPage';

interface AdminGuardProps {
  onRedirectHome: () => void;
  children: ReactNode;
}

export function AdminGuard({ onRedirectHome, children }: AdminGuardProps) {
  const [status, setStatus] = useState<'checking' | 'unauthenticated' | 'authorized'>(
    'checking'
  );
  const redirectRef = useRef(onRedirectHome);
  redirectRef.current = onRedirectHome;
  const mountedRef = useRef(true);

  const verifyAdmin = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      if (mountedRef.current) setStatus('unauthenticated');
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mountedRef.current) return;
      if (!user) {
        setStatus('unauthenticated');
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (!mountedRef.current) return;
      if (error || profile?.role !== 'admin') {
        redirectRef.current();
        return;
      }

      setStatus('authorized');
    } catch {
      if (mountedRef.current) setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void verifyAdmin();

    if (!isSupabaseConfigured || !supabase) {
      return () => {
        mountedRef.current = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!mountedRef.current) return;
      if (event === 'SIGNED_OUT') {
        setStatus('unauthenticated');
      }
    });

    return () => {
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [verifyAdmin]);

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-xs text-text-secondary">
        Verifying admin session...
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <AdminLoginPage
        onSuccess={() => void verifyAdmin()}
        onExitToApp={() => redirectRef.current()}
      />
    );
  }

  return <>{children}</>;
}
