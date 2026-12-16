import { NextRequest, NextResponse } from 'next/server';
import { verifyServerOtp, verifySignedOtpToken } from '@/lib/auth/otpStore';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = body?.email?.trim();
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
