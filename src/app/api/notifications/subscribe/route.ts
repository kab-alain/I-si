import { authorize } from '@/lib/auth/session';
/**
 * API Route: Subscribe to Email Notifications
 */

import { NextRequest, NextResponse } from 'next/server';
import { createSubscription } from '@/lib/db/google-sheets-db';
import { sendVerificationEmail } from '@/lib/email/mailer';
import { z } from 'zod';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@/lib/types/notifications';
import type { NotificationPreferences } from '@/lib/types/notifications';

export async function POST(request: NextRequest) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;
    const body = await request.json();
    const { email, coordinates, preferences, location } = body;

    if (typeof email !== 'string' || email.trim().toLowerCase() !== access.user.email) {
      return NextResponse.json({ error: 'Use the email address on your account' }, { status: 403 });
    }
    // Validate input
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Valid email is required' }, { status: 400 });
    }

    if (!coordinates || typeof coordinates.lat !== 'number' || typeof coordinates.lon !== 'number') {
      return NextResponse.json({ error: 'Valid coordinates are required' }, { status: 400 });
    }

    const eventTypes = preferences?.eventTypes;
    if (!email.match(/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/) ||
        !Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lon) ||
        Math.abs(coordinates.lat) > 90 || Math.abs(coordinates.lon) > 180 ||
        (location != null && !z.string().max(120).safeParse(location).success) ||
        !eventTypes || !Object.keys(DEFAULT_NOTIFICATION_PREFERENCES.eventTypes).every(k => typeof eventTypes[k] === 'boolean') ||
        !['immediate','daily','weekly'].includes(preferences.frequency) ||
        !['low','moderate','high','extreme'].includes(preferences.minSeverity)) {
      return NextResponse.json({ error: 'Invalid subscription preferences or location' }, { status: 400 });
    }
    // Create subscription
    const subscription = await createSubscription(
      email,
      coordinates,
      preferences as NotificationPreferences,
      location
    );

    // Generate verification link
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
    const verificationLink = `${baseUrl}/api/notifications/verify?id=${subscription.id}`;

    // Send verification email
    const emailSent = await sendVerificationEmail(
      email,
      verificationLink,
      location,
      preferences as NotificationPreferences
    );

    if (!emailSent) {
      return NextResponse.json(
        { error: 'Failed to send verification email' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Subscription created. Please check your email to verify.',

    });
  } catch (error) {
    console.error('[API] Subscribe error:', error);

    if (error instanceof Error && error.message === 'Email already subscribed') {
      return NextResponse.json({ error: 'This email is already subscribed' }, { status: 409 });
    }

    return NextResponse.json(
      { error: 'Failed to create subscription' },
      { status: 500 }
    );
  }
}
