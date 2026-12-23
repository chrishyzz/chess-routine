import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY environment variable');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

let pendingSignIn: Promise<void> | null = null;

// Signs in to Supabase as the owner of the Lichess token. Concurrent calls share
// one request, because each new sign-in token invalidates the previous one.
export function signInToSupabase(lichessId: string, accessToken: string): Promise<void> {
  pendingSignIn ??= exchangeLichessToken(lichessId, accessToken).finally(() => {
    pendingSignIn = null;
  });
  return pendingSignIn;
}

async function exchangeLichessToken(lichessId: string, accessToken: string) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.app_metadata.lichess_id === lichessId) return;

  const { data, error } = await supabase.functions.invoke<{ tokenHash: string }>('lichess-login', {
    body: { accessToken },
  });
  if (error || !data) throw new Error('Could not connect your Lichess login to the database. Please try again.');

  const { error: verifyError } = await supabase.auth.verifyOtp({ token_hash: data.tokenHash, type: 'email' });
  if (verifyError) throw verifyError;
}
