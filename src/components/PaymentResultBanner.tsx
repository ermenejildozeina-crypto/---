import { CheckCircle2, X, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Language, TranslationDictionary } from '../data/i18n';
import { PAYMENT_TEXT } from '../data/payment';

interface PaymentResultBannerProps {
  language: Language;
  t: TranslationDictionary;
}

type PaymentStatus = 'success' | 'cancelled';

// Shown after Stripe Checkout redirects back with ?payment=success|cancelled&horse=<id>.
export function PaymentResultBanner({ language, t }: PaymentResultBannerProps) {
  const [result, setResult] = useState<{ status: PaymentStatus; horseId: string } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('payment');
    if (status !== 'success' && status !== 'cancelled') return;
    setResult({ status, horseId: params.get('horse') || '' });
    // Drop the query so a reload doesn't show the banner again.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }, []);

  if (!result) return null;

  const pay = PAYMENT_TEXT[language];
  const horseName = t.horses[result.horseId]?.name || '';
  const isSuccess = result.status === 'success';
  const Icon = isSuccess ? CheckCircle2 : XCircle;

  return (
    <div
      role="status"
      className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg bg-[#F7F6F3] text-[#181715] border border-[#181715]/18 rounded-sm shadow-2xl p-4 flex items-start gap-3"
    >
      <Icon
        className={`w-5 h-5 shrink-0 mt-0.5 ${isSuccess ? 'text-[#3F7A4A]' : 'text-[#9E4234]'}`}
        aria-hidden="true"
      />
      <div className="flex-1 min-w-0 space-y-1">
        <div className="font-semibold text-sm">{isSuccess ? pay.successTitle : pay.cancelledTitle}</div>
        <p className="text-sm text-[#4A4640] leading-relaxed">
          {isSuccess ? pay.successBody(horseName) : pay.cancelledBody}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setResult(null)}
        aria-label={pay.dismiss}
        className="inline-flex items-center justify-center w-8 h-8 text-[#5E584F] hover:text-[#181715] hover:bg-[#181715]/5 rounded-sm cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
