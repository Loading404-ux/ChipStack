import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const clerkPublishableKey = (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ||
  import.meta.env.VITE_PUBLIC_CLERK_PUBLISHABLE_KEY) as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const isClerkConfigured = Boolean(clerkPublishableKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

let activeSupabaseClient: SupabaseClient | null = supabase;

export function setActiveSupabaseClient(client: SupabaseClient | null): void {
  activeSupabaseClient = client ?? supabase;
}

export function getSupabaseClient(): SupabaseClient | null {
  return activeSupabaseClient;
}

export function createClerkSupabaseClient(
  getToken: () => Promise<string | null>
): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    accessToken: async () => (await getToken()) ?? null,
  });
}
