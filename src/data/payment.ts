import type { Language } from './i18n';

// Must match RESERVATION_DEPOSIT_USD_CENTS in api-app.ts.
export const RESERVATION_DEPOSIT_USD = 1000;

export const PAYMENT_TEXT: Record<
  Language,
  {
    payCta: string;
    testNote: string;
    redirecting: string;
    errorNotConfigured: string;
    errorGeneric: string;
    successTitle: string;
    successBody: (horse: string) => string;
    cancelledTitle: string;
    cancelledBody: string;
    dismiss: string;
  }
> = {
  ru: {
    payCta: 'Забронировать — депозит $1 000',
    testNote: 'Тестовая оплата Stripe. Карта 4242 4242 4242 4242, любая будущая дата и CVC.',
    redirecting: 'Переходим к оплате...',
    errorNotConfigured: 'Оплата пока не настроена на сервере (нет тестового ключа Stripe).',
    errorGeneric: 'Не удалось открыть оплату. Попробуйте ещё раз.',
    successTitle: 'Депозит оплачен (тестовый режим)',
    successBody: (horse) => `Бронь на ${horse} принята. Мы свяжемся с вами для согласования просмотра.`,
    cancelledTitle: 'Оплата отменена',
    cancelledBody: 'Деньги не списаны. Вы можете вернуться к оплате в карточке лошади.',
    dismiss: 'Закрыть',
  },
  en: {
    payCta: 'Reserve — $1,000 deposit',
    testNote: 'Stripe test payment. Card 4242 4242 4242 4242, any future date and CVC.',
    redirecting: 'Opening checkout...',
    errorNotConfigured: 'Payments are not configured on the server yet (no Stripe test key).',
    errorGeneric: 'Could not open checkout. Please try again.',
    successTitle: 'Deposit paid (test mode)',
    successBody: (horse) => `Your reservation for ${horse} is confirmed. We will contact you to arrange a viewing.`,
    cancelledTitle: 'Payment cancelled',
    cancelledBody: 'Nothing was charged. You can return to checkout from the horse card.',
    dismiss: 'Close',
  },
  ky: {
    payCta: 'Брондоо — $1 000 депозит',
    testNote: 'Stripe сыноо төлөмү. Карта 4242 4242 4242 4242, каалаган келечек күн жана CVC.',
    redirecting: 'Төлөмгө өтүүдө...',
    errorNotConfigured: 'Төлөм серверде азырынча жөндөлгөн эмес (Stripe сыноо ачкычы жок).',
    errorGeneric: 'Төлөмдү ачуу мүмкүн болбоду. Кайра аракет кылыңыз.',
    successTitle: 'Депозит төлөндү (сыноо режими)',
    successBody: (horse) => `${horse} үчүн брондоо кабыл алынды. Көрүүнү макулдашуу үчүн сиз менен байланышабыз.`,
    cancelledTitle: 'Төлөм жокко чыгарылды',
    cancelledBody: 'Акча алынган жок. Жылкынын карточкасынан төлөмгө кайра кайтсаңыз болот.',
    dismiss: 'Жабуу',
  },
};

export async function startCheckout(horseId: string, language: Language): Promise<void> {
  const res = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ horseId, language }),
  });
  const data = (await res.json().catch(() => null)) as { url?: string; errorCode?: string } | null;
  if (res.ok && data?.url) {
    window.location.assign(data.url);
    return;
  }
  throw new Error(data?.errorCode === 'STRIPE_NOT_CONFIGURED' ? 'NOT_CONFIGURED' : 'GENERIC');
}
