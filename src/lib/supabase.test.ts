import { describe, expect, it } from 'vitest';
import { isSupabaseConfigured, supabase } from './supabase';

describe('supabase client', () => {
  it('initializes client iff VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured', () => {
    expect(typeof isSupabaseConfigured).toBe('boolean');
    if (isSupabaseConfigured) {
      expect(supabase).not.toBeNull();
    } else {
      expect(supabase).toBeNull();
    }
  });
});
