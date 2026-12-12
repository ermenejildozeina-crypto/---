import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import Stripe from 'stripe';
import { getDb, saveInquiry, savePayment } from './db.js';
import { isResendConfigured, sendPaymentNotification } from './notify.js';
import { HORSES } from './src/data/horses.js';

// Reservation deposit charged through Stripe Checkout, in US cents.
export const RESERVATION_DEPOSIT_USD_CENTS = 100_000; // $1,000

function stripeKey(): string {
  // Tolerate stray whitespace or quotes pasted into the dashboard.
  return (process.env.STRIPE_SECRET_KEY || '').trim().replace(/^["']|["']$/g, '');
}

// Only the key type, never the key itself: sk_test, rk_test, sk_live, pk_test, missing, other.
function stripeKeyKind(): string {
  const key = stripeKey();
  if (!key) return 'missing';
  const match = key.match(/^(sk|rk|pk)_(test|live)_/);
  if (match) return `${match[1]}_${match[2]}`;
  if (key.startsWith('whsec_')) return 'webhook_secret';
  if (/^STRIPE_SECRET_KEY\s*=/i.test(key)) return 'includes_variable_name';
  if (/(sk|rk)_test_/.test(key)) return 'test_key_with_extra_text';
  return 'other';
}

function getStripe(): Stripe | null {
  const key = stripeKey();
  // Test mode only: secret or restricted TEST keys. Live keys are refused so no real card can be charged.
  if (!/^(sk|rk)_test_/.test(key)) return null;
  return new Stripe(key);
}

function siteOrigin(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] || req.protocol;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.get('host');
  return `${proto}://${host}`;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.post('/api/checkout', async (req: Request, res: Response) => {
    const stripe = getStripe();
    if (!stripe) {
      res.status(503).json({ errorCode: 'STRIPE_NOT_CONFIGURED' });
      return;
    }

    const horseId = typeof req.body?.horseId === 'string' ? req.body.horseId : '';
    const language = ['ru', 'en', 'ky'].includes(req.body?.language) ? req.body.language : 'ru';
    const horse = HORSES.find((h) => h.id === horseId);
    if (!horse) {
      res.status(400).json({ errorCode: 'UNKNOWN_HORSE' });
      return;
    }

    try {
      const origin = siteOrigin(req);
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        locale: language === 'en' ? 'en' : 'ru',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: RESERVATION_DEPOSIT_USD_CENTS,
              product_data: {
                name: `Reservation deposit — ${horse.latinName}`,
                description: `${horse.name} · ${horse.breed}, ${horse.birthYear}. Full price $${horse.priceUsd.toLocaleString('en-US')}.`,
              },
            },
          },
        ],
        metadata: { horseId: horse.id },
        phone_number_collection: { enabled: true },
        success_url: `${origin}/?payment=success&horse=${encodeURIComponent(horse.id)}&lang=${language}`,
        cancel_url: `${origin}/?payment=cancelled&horse=${encodeURIComponent(horse.id)}&lang=${language}`,
      });
      res.json({ url: session.url });
    } catch (err) {
      console.error('Stripe checkout failed:', err);
      res.status(502).json({ errorCode: 'STRIPE_ERROR' });
    }
  });

  // Stripe webhook (event: checkout.session.completed) → e-mail to the owner via Resend.
  // Instead of a signing secret, the event is re-fetched from Stripe by id with our own
  // key, so a forged request can't trigger an e-mail.
  app.post('/api/stripe-webhook', async (req: Request, res: Response) => {
    const stripe = getStripe();
    if (!stripe) {
      res.status(503).json({ errorCode: 'STRIPE_NOT_CONFIGURED' });
      return;
    }
    const eventId = typeof req.body?.id === 'string' ? req.body.id : '';
    if (!eventId.startsWith('evt_')) {
      res.status(400).json({ errorCode: 'BAD_EVENT' });
      return;
    }

    let event: Stripe.Event;
    try {
      event = await stripe.events.retrieve(eventId);
    } catch {
      res.status(400).json({ errorCode: 'UNKNOWN_EVENT' });
      return;
    }

    if (event.type !== 'checkout.session.completed') {
      res.json({ received: true, ignored: event.type });
      return;
    }
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status !== 'paid') {
      res.json({ received: true, ignored: 'unpaid' });
      return;
    }

    // Record the payment in Supabase. A session already stored means this is a Stripe
    // retry of an event we handled, so the e-mail isn't sent twice.
    let stored: boolean | null = null;
    const db = getDb();
    if (db) {
      try {
        stored = await savePayment(db, session);
        if (!stored) {
          res.json({ received: true, duplicate: true });
          return;
        }
      } catch (err) {
        // Don't lose the e-mail because the database is down; log and carry on.
        console.error('Saving payment to Supabase failed:', err);
      }
    }

    try {
      await sendPaymentNotification(session);
      res.json({ received: true, stored, notified: true });
    } catch (err) {
      console.error('Payment notification failed:', err);
      // Non-2xx makes Stripe retry the webhook later.
      res.status(500).json({ errorCode: 'NOTIFY_FAILED' });
    }
  });

  // Viewing request from the booking form → Supabase "inquiries" table.
  app.post('/api/inquiry', async (req: Request, res: Response) => {
    const db = getDb();
    if (!db) {
      res.status(503).json({ errorCode: 'DB_NOT_CONFIGURED' });
      return;
    }

    const str = (value: unknown, max: number): string =>
      typeof value === 'string' ? value.trim().slice(0, max) : '';
    const name = str(req.body?.name, 120);
    const phone = str(req.body?.phone, 40);
    const email = str(req.body?.email, 200);
    const interest = str(req.body?.interest, 60);
    const comment = str(req.body?.comment, 2000);
    const visitFormat = req.body?.visitFormat === 'video' ? 'video' : 'onsite';
    const language = ['ru', 'en', 'ky'].includes(req.body?.language) ? req.body.language : 'ru';

    const validInterest =
      interest === 'general' || interest === 'youngstock' || HORSES.some((h) => h.id === interest);
    if (
      name.length < 2 ||
      phone.replace(/\D/g, '').length < 9 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !validInterest
    ) {
      res.status(400).json({ errorCode: 'INVALID_INPUT' });
      return;
    }

    try {
      const bookingCode = await saveInquiry(db, {
        name,
        phone,
        email: email || null,
        interest,
        visitFormat,
        comment: comment || null,
        language,
      });
      res.json({ bookingCode });
    } catch (err) {
      console.error('Saving inquiry failed:', err);
      res.status(502).json({ errorCode: 'DB_ERROR' });
    }
  });

  app.get('/api/notify-status', async (_req: Request, res: Response) => {
    const db = getDb();
    let supabaseTables: string = 'not_configured';
    if (db) {
      const [inq, pay] = await Promise.all([
        db.from('inquiries').select('id', { head: true, count: 'exact' }),
        db.from('payments').select('id', { head: true, count: 'exact' }),
      ]);
      supabaseTables = inq.error || pay.error ? `error: ${(inq.error || pay.error)!.message}` : 'ok';
    }
    res.json({
      stripe: Boolean(getStripe()),
      stripeKeyType: stripeKeyKind(),
      resend: isResendConfigured(),
      resendApiKey: Boolean(process.env.RESEND_API_KEY),
      notifyEmail: Boolean(process.env.NOTIFY_EMAIL),
      supabase: Boolean(db),
      supabaseTables,
    });
  });

  app.get('/api/maps-config', (_req: Request, res: Response) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ apiKey });
  });

  app.get('/api/maps-geocode', async (req: Request, res: Response) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    if (!apiKey) {
      res.status(503).json({
        errorCode: 'MISSING_MAPS_API_KEY',
        error: 'Google Maps API key is not configured.',
      });
      return;
    }

    const rawAddress = typeof req.query.address === 'string' ? req.query.address.trim() : '';
    if (!rawAddress || rawAddress.length > 300) {
      res.status(400).json({
        errorCode: 'INVALID_ADDRESS',
        error: 'A valid address query parameter is required.',
      });
      return;
    }

    const rawLang = typeof req.query.language === 'string' ? req.query.language : 'ru';
    const languageCode = rawLang === 'en' || rawLang === 'ky' ? rawLang : 'ru';

    try {
      const encodedAddress = encodeURIComponent(rawAddress);
      const url = `https://geocode.googleapis.com/v4/geocode/address/${encodedAddress}?regionCode=kg&languageCode=${languageCode}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'results.placeId,results.location,results.formattedAddress,results.viewport',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      const payload = (await upstream.json().catch(() => null)) as {
        results?: Array<{
          placeId?: string;
          location?: { latitude?: number; longitude?: number };
          formattedAddress?: string;
        }>;
        error?: { status?: string; message?: string; code?: number };
      } | null;

      if (
        upstream.status === 429 ||
        payload?.error?.status === 'RESOURCE_EXHAUSTED' ||
        payload?.error?.code === 429
      ) {
        res.status(429).json({
          error: {
            status: 'RESOURCE_EXHAUSTED',
            message: payload?.error?.message || 'Google Maps Platform quota reached.',
          },
        });
        return;
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({
          errorCode: 'GEOCODE_UPSTREAM_ERROR',
          error: payload?.error?.message || 'Unable to geocode address.',
        });
        return;
      }

      const firstResult = payload?.results?.[0];
      const lat = firstResult?.location?.latitude;
      const lng = firstResult?.location?.longitude;

      if (typeof lat !== 'number' || typeof lng !== 'number') {
        res.status(404).json({
          errorCode: 'ADDRESS_NOT_FOUND',
          error: 'No matching location returned.',
        });
        return;
      }

      res.json({
        lat,
        lng,
        placeId: firstResult?.placeId ?? '',
        formattedAddress: firstResult?.formattedAddress ?? '',
      });
    } catch (err: unknown) {
      console.error('Geocoding proxy error:', err);
      res.status(502).json({
        errorCode: 'GEOCODE_FETCH_FAILED',
        error: err instanceof Error ? err.message : 'Geocoding request failed.',
      });
    }
  });


  return app;
}
