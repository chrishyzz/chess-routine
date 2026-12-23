// Exchanges a Lichess access token for a Supabase sign-in, so that Row Level
// Security can tell who is asking. Deploy with JWT verification off: callers
// are not signed in to Supabase yet, and the Lichess token is checked here.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function respond(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return respond(405, { error: 'Method not allowed' });

  try {
    const body = await request.json().catch(() => null);
    const accessToken = body?.accessToken;
    if (typeof accessToken !== 'string' || !/^[\w-]+$/.test(accessToken)) {
      return respond(400, { error: 'Missing Lichess access token' });
    }

    // Lichess says whose token this is; the browser's own claim is never used.
    const account = await fetch('https://lichess.org/api/account', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (account.status === 401) return respond(401, { error: 'Lichess rejected the access token' });
    if (!account.ok) return respond(502, { error: 'Lichess is unavailable' });
    const lichessId = (await account.json()).id;
    if (typeof lichessId !== 'string' || !/^[a-z0-9_-]+$/.test(lichessId)) {
      return respond(502, { error: 'Unexpected response from Lichess' });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    // .invalid can never receive mail, so nobody can claim this address.
    const email = `${lichessId}@lichess.invalid`;
    const { error: createError } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: { lichess_id: lichessId },
    });
    if (createError && createError.code !== 'email_exists') throw createError;

    const { data, error: linkError } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    if (linkError) throw linkError;

    // Only this function can set app_metadata. A mismatch means the address was
    // registered some other way, so do not hand out a sign-in for it.
    if (data.user.app_metadata.lichess_id !== lichessId) {
      return respond(409, { error: 'Account is not linked to this Lichess user' });
    }

    return respond(200, { tokenHash: data.properties.hashed_token });
  } catch (error) {
    console.error('lichess-login failed:', error);
    return respond(500, { error: 'Sign-in failed' });
  }
});
