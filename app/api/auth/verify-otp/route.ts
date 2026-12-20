import { NextRequest, NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { verifyServerOtp, verifySignedOtpToken } from '@/lib/auth/otpStore';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = body?.email?.trim().toLowerCase();
    const code = body?.code?.trim();

    if (!email || !code) {
      return NextResponse.json(
        { success: false, error: 'Email and 6-digit code are required.' },
        { status: 400 }
      );
    }

    const memResult = verifyServerOtp(email, code);
    const token = req.cookies.get('careerpilot_otp_token')?.value;
    const result = memResult.success ? memResult : verifySignedOtpToken(token, email, code);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || 'Invalid OTP code.' },
        { status: 400 }
      );
    }

    const res = NextResponse.json({
      success: true,
      message: 'OTP verified successfully.',
    });
    res.cookies.set('careerpilot_otp_token', '', { path: '/', maxAge: 0 });

    // Mint a real Supabase Auth session so auth.uid() works across all pages and API routes
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && supabaseAnonKey && serviceRoleKey) {
      try {
        const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        let linkData = await admin.auth.admin.generateLink({
          type: 'magiclink',
          email,
        });

        if (linkData.error) {
          await admin.auth.admin.createUser({
            email,
            email_confirm: true,
          });
          linkData = await admin.auth.admin.generateLink({
            type: 'magiclink',
            email,
          });
        }

        const hashedToken = linkData.data?.properties?.hashed_token;
        if (hashedToken) {
          const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
            cookies: {
              getAll() {
                return req.cookies.getAll();
              },
              setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                  res.cookies.set(name, value, options);
                });
              },
            },
          });

          await supabase.auth.verifyOtp({
            token_hash: hashedToken,
            type: 'magiclink',
          });
        }
      } catch (sessionErr) {
        console.error('Failed to mint Supabase session after OTP verification:', sessionErr);
      }
    }

    return res;
  } catch (error: unknown) {
    console.error('Error in verify-otp route:', error);
    const errMsg = error instanceof Error ? error.message : 'Verification failed.';
    return NextResponse.json(
      { success: false, error: errMsg },
      { status: 500 }
    );
  }
}
