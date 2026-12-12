// Supabase access for the server only. Uses the service_role key, which must never reach the browser.
// Tables are defined in supabase/schema.sql.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';

let client: SupabaseClient | null = null;

export function getDb(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export interface InquiryInput {
  name: string;
  phone: string;
  email: string | null;
  interest: string;
  visitFormat: 'onsite' | 'video';
  comment: string | null;
  language: string;
}

export async function saveInquiry(db: SupabaseClient, input: InquiryInput): Promise<string> {
  // Retry on the rare booking-code collision (unique constraint, Postgres code 23505).
  for (let attempt = 0; attempt < 5; attempt++) {
    const bookingCode = `AT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const { error } = await db.from('inquiries').insert({
      booking_code: bookingCode,
      name: input.name,
      phone: input.phone,
      email: input.email,
      interest: input.interest,
      visit_format: input.visitFormat,
      comment: input.comment,
      language: input.language,
    });
    if (!error) return bookingCode;
    if (error.code !== '23505') throw new Error(`Supabase insert failed: ${error.message}`);
  }
  throw new Error('Could not allocate a unique booking code');
}

/** Records a paid Checkout session. Returns false if it was already recorded (a webhook retry). */
export async function savePayment(db: SupabaseClient, session: Stripe.Checkout.Session): Promise<boolean> {
  const { data, error } = await db
    .from('payments')
    .upsert(
      {
        stripe_session_id: session.id,
        horse_id: session.metadata?.horseId ?? null,
        amount_total: session.amount_total,
        currency: session.currency,
        customer_name: session.customer_details?.name ?? null,
        customer_email: session.customer_details?.email ?? null,
        customer_phone: session.customer_details?.phone ?? null,
        livemode: session.livemode,
      },
      { onConflict: 'stripe_session_id', ignoreDuplicates: true }
    )
    .select('id');
  if (error) throw new Error(`Supabase insert failed: ${error.message}`);
  return (data?.length ?? 0) > 0;
}
