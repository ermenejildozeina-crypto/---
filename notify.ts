// Payment notification e-mails sent through the Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email).
import type Stripe from 'stripe';
import { HORSES } from './src/data/horses.js';

// Resend's shared sender works without a verified domain, but only delivers to the
// address the Resend account was registered with. Set RESEND_FROM once a domain is verified.
const DEFAULT_FROM = 'Ала-Тоо Асыл Тукум <onboarding@resend.dev>';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function formatAmount(amount: number | null, currency: string | null): string {
  if (amount == null) return '—';
  return `${(amount / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2 })} ${(currency || '').toUpperCase()}`;
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL);
}

export async function sendPaymentNotification(session: Stripe.Checkout.Session): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (!apiKey || !to) throw new Error('Resend is not configured (RESEND_API_KEY / NOTIFY_EMAIL)');

  const horse = HORSES.find((h) => h.id === session.metadata?.horseId);
  const horseLabel = horse ? `${horse.name} (${horse.latinName}), ${horse.breed}, ${horse.birthYear}` : session.metadata?.horseId || '—';
  const customer = session.customer_details;
  const rows: [string, string][] = [
    ['Лошадь', horseLabel],
    ['Сумма', formatAmount(session.amount_total, session.currency)],
    ['Полная цена лошади', horse ? `$${horse.priceUsd.toLocaleString('ru-RU')}` : '—'],
    ['Покупатель', customer?.name || '—'],
    ['E-mail покупателя', customer?.email || '—'],
    ['Телефон', customer?.phone || '—'],
    ['Режим', session.livemode ? 'LIVE' : 'Тестовый (деньги не списаны)'],
    ['Stripe Checkout', session.id],
  ];

  const html = `<div style="font-family:Arial,sans-serif;color:#181715">
<h2 style="margin:0 0 12px">Оплачен депозит за бронь</h2>
<table style="border-collapse:collapse;font-size:14px">
${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#6B645A">${escapeHtml(k)}</td><td style="padding:4px 0"><b>${escapeHtml(v)}</b></td></tr>`).join('\n')}
</table>
<p style="font-size:13px;color:#6B645A;margin-top:16px">Свяжитесь с покупателем, чтобы согласовать просмотр.</p>
</div>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || DEFAULT_FROM,
      to: [to],
      reply_to: customer?.email || undefined,
      subject: `${session.livemode ? '' : '[ТЕСТ] '}Депозит оплачен: ${horse?.name ?? 'бронь'} — ${formatAmount(session.amount_total, session.currency)}`,
      html,
      text,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  }
}
