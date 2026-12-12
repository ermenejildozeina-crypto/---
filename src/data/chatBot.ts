// Rule-based stud concierge: answers from the site's own data, no AI model or API key.
import { HORSES, type BreedFilter, type DisciplineFilter, type HorseRecord } from './horses';
import { TRANSLATIONS, type Language } from './i18n';

export type Currency = 'USD' | 'KGS';

export interface BotTurn {
  role: 'user' | 'assistant';
  text: string;
}

const PHONE = '+996 (555) 840-210';
const EMAIL = 'concierge@alatoo-asyl.kg';

type Intent =
  | 'greeting'
  | 'thanks'
  | 'price'
  | 'documents'
  | 'delivery'
  | 'viewing'
  | 'pedigree'
  | 'catalog'
  | 'farm';

// Lower-case stems in Russian, English and Kyrgyz. A message matches when it contains a stem.
const INTENT_STEMS: Record<Intent, string[]> = {
  greeting: ['привет', 'здравств', 'добрый', 'салам', 'hello', ' hi ', ' hey', 'good morning', 'кандай'],
  thanks: ['спасиб', 'благодар', 'thank', 'thx', 'рахмат', 'ыракмат'],
  price: ['цен', 'стоим', 'сколько', 'стоит', 'бюджет', 'дешев', 'дорог', 'price', 'cost', 'how much', 'budget', 'cheap', 'afford', 'баа', 'канча', 'арзан', 'кымбат'],
  documents: ['документ', 'паспорт', 'рентген', 'ветерин', ' вет ', 'днк', 'чип', 'здоров', 'анализ', 'document', 'passport', 'x-ray', 'xray', 'radiograph', ' vet', 'dna', 'chip', 'health', 'papers', 'ден соолук'],
  delivery: ['достав', 'экспорт', 'перевоз', 'вывоз', 'транспорт', 'казахстан', 'россия', 'узбек', 'оаэ', ' рф ', 'дубай', 'карантин', 'таможн', 'deliver', 'export', 'transport', 'ship', 'kazakhstan', 'russia', 'uzbek', 'uae', 'dubai', 'quarantine', 'customs', 'жеткир', 'ташуу', 'казакстан', 'бааэ', 'баэ'],
  viewing: ['просмотр', 'посмотр', 'запис', 'визит', 'приех', 'приезж', 'видео', 'телефон', 'контакт', 'адрес', ' где ', 'почт', 'связ', 'viewing', 'visit', 'book', 'appointment', 'video', 'contact', 'phone', 'call', 'address', 'where', 'email', 'көрүү', 'көрүүгө', 'жазыл', 'байланыш', 'дарек', 'кайда', 'телефон'],
  pedigree: ['родослов', 'отец', 'мать', 'предк', 'линия', 'кровь', 'pedigree', ' sire', ' dam ', 'bloodline', 'lineage', 'санжыра', 'атасы', 'энеси'],
  catalog: ['все лошад', 'список', 'каталог', 'какие лошад', 'какие есть', 'что есть', 'в наличии', 'all horses', 'list', 'catalog', 'catalogue', 'available', 'what horses', 'which horses', 'бардык', 'тизме', 'кандай жылкы'],
  farm: ['высот', 'пастбищ', 'о заводе', 'о вас', 'опыт', 'сколько лет', 'директор', 'руковод', 'altitude', 'pasture', 'about', 'farm', 'experience', 'director', 'бийиктик', 'жайыт', 'тажрыйба', 'жетекчи'],
};

const DISCIPLINE_STEMS: Record<Exclude<DisciplineFilter, 'all'>, string[]> = {
  racing: ['скач', 'байге', 'бег', 'гонк', 'пробег', 'кок-бору', 'кокбору', 'улак', 'рысист', 'race', 'racing', 'baige', 'endurance', 'trot', 'speed', 'ат чабыш', 'чабыш', 'жарыш', 'көк бөрү'],
  dressage: ['выездк', 'конкур', 'шоу', 'прыж', 'dressage', 'jump', 'show', 'жарыш аты', 'секир'],
  breeding: ['развед', 'племен', 'кобыл', 'воспроизв', 'потомств', 'breed', 'mare', 'broodmare', 'foal', 'тукум', 'бээ', 'кулун'],
};

const BREED_STEMS: Record<Exclude<BreedFilter, 'all'>, string[]> = {
  'akhal-teke': ['ахалтек', 'ахал-тек', 'akhal', 'teke'],
  thoroughbred: ['чистокровн', 'английск', 'thoroughbred', 'англис'],
  'new-kyrgyz': ['новокирг', 'кыргызск', 'киргизск', 'new kyrgyz', 'kyrgyz sport', 'жаңы кыргыз'],
  arabian: ['араб', 'arab'],
  hanoverian: ['ганновер', 'hanover'],
  orlov: ['орлов', 'рысак', 'orlov', 'trotter'],
  don: ['донск', ' don '],
  friesian: ['фриз', 'friesian', 'frisian'],
  karabair: ['карабаир', 'karabair'],
};

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/ё/g, 'е').replace(/[«»"“”!?.,;:()]/g, ' ').replace(/\s+/g, ' ')} `;
}

function matchesAny(text: string, stems: string[]): boolean {
  return stems.some((stem) => text.includes(stem));
}

function nameKeys(horse: HorseRecord): string[] {
  const variants = [horse.name, horse.latinName, ...Object.values(TRANSLATIONS).map((d) => d.horses[horse.id]?.name ?? '')];
  const keys = new Set<string>();
  for (const v of variants) {
    const low = v.toLowerCase().replace(/ё/g, 'е');
    if (!low) continue;
    keys.add(low);
    keys.add(low.replace(/-/g, ' '));
    keys.add(low.replace(/-/g, ''));
  }
  return [...keys];
}

const HORSE_KEYS = HORSES.map((horse) => ({ horse, keys: nameKeys(horse) }));

function findHorses(text: string): HorseRecord[] {
  return HORSE_KEYS.filter(({ keys }) => keys.some((k) => text.includes(k))).map(({ horse }) => horse);
}

function detectIntents(text: string): Set<Intent> {
  const found = new Set<Intent>();
  for (const intent of Object.keys(INTENT_STEMS) as Intent[]) {
    if (matchesAny(text, INTENT_STEMS[intent])) found.add(intent);
  }
  return found;
}

function detectDiscipline(text: string): Exclude<DisciplineFilter, 'all'> | null {
  for (const key of Object.keys(DISCIPLINE_STEMS) as Exclude<DisciplineFilter, 'all'>[]) {
    if (matchesAny(text, DISCIPLINE_STEMS[key])) return key;
  }
  return null;
}

function detectBreed(text: string): Exclude<BreedFilter, 'all'> | null {
  for (const key of Object.keys(BREED_STEMS) as Exclude<BreedFilter, 'all'>[]) {
    if (matchesAny(text, BREED_STEMS[key])) return key;
  }
  return null;
}

// Reads a budget like "до 40000", "under $40k", "40 000 долларов", "3 млн сом".
function detectBudget(text: string, currency: Currency): { amount: number; currency: Currency } | null {
  const match = text.match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(k|к|тыс|thousand|млн|million|миллион)?/i);
  if (!match) return null;
  let amount = Number(match[1].replace(/\s/g, '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = (match[2] || '').toLowerCase();
  if (unit === 'k' || unit === 'к' || unit === 'тыс' || unit === 'thousand') amount *= 1_000;
  if (unit === 'млн' || unit === 'million' || unit === 'миллион') amount *= 1_000_000;
  if (amount < 1_000 || (amount >= 1900 && amount <= 2100 && !unit)) return null; // ignore birth years
  let cur: Currency = currency;
  if (/\$|usd|доллар|dollar/.test(text)) cur = 'USD';
  else if (/сом|kgs|som/.test(text)) cur = 'KGS';
  else if (amount >= 500_000) cur = 'KGS';
  return { amount, currency: cur };
}

function formatNumber(value: number): string {
  return value.toLocaleString('ru-RU').replace(/ /g, ' ');
}

function priceLabel(horse: HorseRecord, currency: Currency, language: Language): string {
  const som = language === 'en' ? 'KGS' : 'сом';
  const usd = `$${formatNumber(horse.priceUsd)}`;
  const kgs = `${formatNumber(horse.priceKgs)} ${som}`;
  return currency === 'USD' ? `${usd} (${kgs})` : `${kgs} (${usd})`;
}

function localized(horse: HorseRecord, language: Language) {
  return TRANSLATIONS[language].horses[horse.id] ?? {
    name: horse.name,
    breed: horse.breed,
    gender: horse.gender,
    coat: horse.coat,
    line: horse.line,
    registryId: horse.registryId,
    discipline: horse.discipline,
    availability: horse.availability,
    vetSummary: horse.vetSummary,
    description: horse.description,
    imageAlt: horse.imageAlt,
    pedigree: horse.pedigree,
  };
}

function shortLine(horse: HorseRecord, currency: Currency, language: Language): string {
  const h = localized(horse, language);
  return `• ${h.name} — ${h.breed}, ${horse.birthYear}, ${h.discipline}. ${priceLabel(horse, currency, language)}`;
}

const TEXT = {
  ru: {
    greeting: 'Здравствуйте! Я консультант завода «Ала-Тоо Асыл Тукум». Спросите о конкретной лошади, породе, цене, документах, доставке или записи на просмотр.',
    thanks: 'Пожалуйста! Если появятся вопросы, пишите. Записаться на просмотр можно через форму на странице.',
    horseCard: (name: string, breed: string, gender: string, year: number, coat: string, height: number, line: string, discipline: string, price: string, availability: string) =>
      `${name} — ${breed}, ${gender.toLowerCase()}, ${year} г. р., масть: ${coat.toLowerCase()}, высота в холке ${height} см.\n${line}. Направление: ${discipline}.\nЦена: ${price}.\nСтатус: ${availability}.`,
    vet: (name: string, vet: string, reg: string) => `${name}: ${vet}\nРеестр: ${reg}.`,
    pedigree: (name: string, sire: string, dam: string, psire: string, msire: string) =>
      `Родословная: ${name}\nОтец: ${sire}\nМать: ${dam}\nДед по отцу: ${psire}\nДед по матери: ${msire}`,
    listIntro: (n: number) => `В фонде сейчас ${n} лошадей:`,
    disciplineIntro: {
      racing: 'Для скачек, байге и пробегов подойдут:',
      dressage: 'Для выездки, конкура и шоу подойдут:',
      breeding: 'Для племенного разведения подойдут:',
    },
    breedIntro: (breed: string) => `Лошади породы «${breed}»:`,
    budgetIntro: (amount: string) => `В пределах ${amount}:`,
    budgetNone: (amount: string, cheapest: string) => `В пределах ${amount} лошадей нет. Самая доступная:\n${cheapest}`,
    priceIntro: 'Цены, от доступных к дорогим:',
    documents: 'В стоимость входят: паспорт ВНИИК / Жокей-клуба / ГПК КР / FEI, микрочип ISO, ДНК-подтверждение происхождения и свежие ветеринарные заключения с цифровым рентгеном. Независимый ветеринарный осмотр перед покупкой приветствуется.',
    delivery: 'Доставку организуем коневозами или авиаперевозкой в Казахстан, Россию, Узбекистан и ОАЭ. Карантин и таможенное оформление берём на себя.',
    viewing: `Просмотры проходят в с. Кичи-Джаргылчак (Джети-Огузский район, Иссык-Куль) или по HD-видеосвязи, ежедневно с 08:30 до 18:00 по записи.\nТелефон: ${PHONE}\nПочта: ${EMAIL}\nЗаписаться можно через форму на странице.`,
    farm: 'Завод расположен в с. Кичи-Джаргылчак (Джети-Огузский район, Иссык-Куль) на высоте 1 650 м. Высокогорное содержание развивает объём лёгких и плотность костей. 42 племенные головы, 14 лет селекции, экспорт в Казахстан, РФ и ОАЭ. Руководитель: Исмаилов Улан Жумабекович.',
    fallback: `Я консультант-помощник и отвечаю на вопросы о наших лошадях. Можно спросить, например:\n• «Какие лошади есть?»\n• «Расскажи про Ак-Шумкар»\n• «Лошадь для байге до 40 000 $»\n• «Какие документы входят?»\n• «Как доставить в Казахстан?»\nДля других вопросов звоните: ${PHONE}.`,
  },
  en: {
    greeting: 'Hello! I am the Ala-Too Asyl Tukum concierge. Ask me about a specific horse, a breed, prices, documents, delivery or booking a viewing.',
    thanks: 'You are welcome! Write any time. You can book a viewing with the form on the page.',
    horseCard: (name: string, breed: string, gender: string, year: number, coat: string, height: number, line: string, discipline: string, price: string, availability: string) =>
      `${name} — ${breed}, ${gender.toLowerCase()}, born ${year}, ${coat.toLowerCase()}, ${height} cm at the withers.\n${line}. Focus: ${discipline}.\nPrice: ${price}.\nStatus: ${availability}.`,
    vet: (name: string, vet: string, reg: string) => `${name}: ${vet}\nRegistry: ${reg}.`,
    pedigree: (name: string, sire: string, dam: string, psire: string, msire: string) =>
      `Pedigree: ${name}\nSire: ${sire}\nDam: ${dam}\nPaternal grandsire: ${psire}\nMaternal grandsire: ${msire}`,
    listIntro: (n: number) => `There are ${n} horses in the portfolio:`,
    disciplineIntro: {
      racing: 'For racing, baige and endurance:',
      dressage: 'For dressage, show jumping and show:',
      breeding: 'For breeding:',
    },
    breedIntro: (breed: string) => `${breed} horses:`,
    budgetIntro: (amount: string) => `Within ${amount}:`,
    budgetNone: (amount: string, cheapest: string) => `No horses within ${amount}. The most affordable is:\n${cheapest}`,
    priceIntro: 'Prices, from lowest to highest:',
    documents: 'Every horse comes with VNIIK / Jockey Club / Kyrgyz State Studbook / FEI papers, an ISO microchip, DNA parentage verification and recent vet reports with digital X-rays. Independent pre-purchase vet checks are welcome.',
    delivery: 'We arrange transport by specialised horse floats or air freight to Kazakhstan, Russia, Uzbekistan and the UAE, including quarantine and customs.',
    viewing: `Viewings take place in Kichi-Jargylchak (Jeti-Oguz District, Issyk-Kul) or by live HD video, daily 08:30–18:00 by appointment.\nPhone: ${PHONE}\nEmail: ${EMAIL}\nYou can book with the form on the page.`,
    farm: 'The stud is in Kichi-Jargylchak village (Jeti-Oguz District, Issyk-Kul) at 1,650 m. High-altitude rearing builds lung volume and dense bone. 42 breeding horses, 14 years of selection, exports to Kazakhstan, Russia and the UAE. Director: Ulan Zhumabekovich Ismailov.',
    fallback: `I am an automated concierge that answers questions about our horses. Try, for example:\n• "Which horses are available?"\n• "Tell me about Ak-Shumkar"\n• "A horse for baige under $40,000"\n• "What documents are included?"\n• "How do you deliver to Kazakhstan?"\nFor anything else, call ${PHONE}.`,
  },
  ky: {
    greeting: 'Саламатсызбы! Мен «Ала-Тоо Асыл Тукум» заводунун кеңешчисимин. Белгилүү бир жылкы, тукум, баа, документтер, жеткирүү же көрүүгө жазылуу тууралуу сураңыз.',
    thanks: 'Эч нерсе эмес! Суроолор болсо жазыңыз. Көрүүгө баракчадагы форма аркылуу жазылсаңыз болот.',
    horseCard: (name: string, breed: string, gender: string, year: number, coat: string, height: number, line: string, discipline: string, price: string, availability: string) =>
      `${name} — ${breed}, ${gender.toLowerCase()}, ${year}-ж. туулган, түсү: ${coat.toLowerCase()}, чокусунун бийиктиги ${height} см.\n${line}. Багыты: ${discipline}.\nБаасы: ${price}.\nАбалы: ${availability}.`,
    vet: (name: string, vet: string, reg: string) => `${name}: ${vet}\nРеестр: ${reg}.`,
    pedigree: (name: string, sire: string, dam: string, psire: string, msire: string) =>
      `Санжырасы: ${name}\nАтасы: ${sire}\nЭнеси: ${dam}\nАтасынын атасы: ${psire}\nЭнесинин атасы: ${msire}`,
    listIntro: (n: number) => `Азыр заводдо ${n} жылкы бар:`,
    disciplineIntro: {
      racing: 'Ат чабыш, байге жана алыс аралыкка чабуу үчүн:',
      dressage: 'Выездка, конкур жана шоу үчүн:',
      breeding: 'Асыл тукум өстүрүү үчүн:',
    },
    breedIntro: (breed: string) => `«${breed}» тукумундагы жылкылар:`,
    budgetIntro: (amount: string) => `${amount} чегинде:`,
    budgetNone: (amount: string, cheapest: string) => `${amount} чегинде жылкы жок. Эң арзаны:\n${cheapest}`,
    priceIntro: 'Баалары, арзандан кымбатка:',
    documents: 'Баасына кирет: ВНИИК / Жокей-клуб / КР мамлекеттик тукум китеби / FEI паспорту, ISO микрочип, тегин ДНК менен ырастоо жана санариптик рентгени бар ветеринардык корутундулар. Сатып алуудан мурун көз карандысыз ветеринардын текшерүүсүнө макулбуз.',
    delivery: 'Казакстанга, Орусияга, Өзбекстанга жана БАЭге атайын жылкы ташуучу унаалар же учак менен жеткиребиз. Карантин жана бажы иштерин өзүбүз уюштурабыз.',
    viewing: `Көрүү Кичи-Жаргылчак айылында (Жети-Өгүз району, Ысык-Көл) же HD видео байланыш аркылуу өтөт, күн сайын 08:30дан 18:00гө чейин, алдын ала жазылуу менен.\nТелефон: ${PHONE}\nПочта: ${EMAIL}\nБаракчадагы форма аркылуу жазылсаңыз болот.`,
    farm: 'Завод Кичи-Жаргылчак айылында (Жети-Өгүз району, Ысык-Көл), 1 650 м бийиктикте жайгашкан. Бийик тоодо багуу өпкөнү жана сөөктү бекемдейт. 42 асыл тукум жылкы, 14 жылдык селекция тажрыйбасы, Казакстанга, Орусияга жана БАЭге экспорт. Жетекчи: Исмаилов Улан Жумабекович.',
    fallback: `Мен жылкыларыбыз тууралуу суроолорго жооп берген автоматтык кеңешчимин. Мисалы, мындай сураңыз:\n• «Кандай жылкылар бар?»\n• «Ак-Шумкар жөнүндө айтып бер»\n• «Байгеге 40 000 $ чейин жылкы»\n• «Кандай документтер кирет?»\n• «Казакстанга кантип жеткиресиздер?»\nБашка суроолор боюнча чалыңыз: ${PHONE}.`,
  },
} as const;

function horseCard(horse: HorseRecord, language: Language, currency: Currency): string {
  const h = localized(horse, language);
  return TEXT[language].horseCard(h.name, h.breed, h.gender, horse.birthYear, h.coat, horse.heightCm, h.line, h.discipline, priceLabel(horse, currency, language), h.availability);
}

function lastMentionedHorse(history: BotTurn[]): HorseRecord | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const found = findHorses(normalize(history[i].text));
    if (found.length === 1) return found[0];
  }
  return null;
}

export function getBotReply(history: BotTurn[], language: Language, currency: Currency): string {
  const L = TEXT[language];
  const lastUser = [...history].reverse().find((m) => m.role === 'user');
  if (!lastUser) return L.greeting;

  const text = normalize(lastUser.text);
  const intents = detectIntents(text);
  const discipline = detectDiscipline(text);
  const breed = detectBreed(text);
  const budget = detectBudget(text, currency);
  const named = findHorses(text);

  // Follow-up questions ("а цена?", "and the pedigree?") refer to the last horse discussed.
  const asksAboutHorse = intents.has('price') || intents.has('documents') || intents.has('pedigree');
  const contextHorse = named.length === 0 && asksAboutHorse && !discipline && !breed && !budget
    ? lastMentionedHorse(history.slice(0, -1))
    : null;
  const focus = named.length > 0 ? named : contextHorse ? [contextHorse] : [];

  if (focus.length > 0) {
    const parts = focus.map((horse) => {
      const h = localized(horse, language);
      if (intents.has('pedigree')) {
        const p = h.pedigree;
        return L.pedigree(h.name, `${p.sire.name} (${p.sire.origin})`, `${p.dam.name} (${p.dam.origin})`, p.paternalGrandsire.name, p.maternalGrandsire.name);
      }
      if (intents.has('documents')) return L.vet(h.name, h.vetSummary, h.registryId);
      return horseCard(horse, language, currency);
    });
    return parts.join('\n\n');
  }

  let pool = HORSES;
  const intro: string[] = [];
  if (breed) {
    pool = pool.filter((h) => h.breedCategory === breed);
    const sample = pool[0];
    if (sample) intro.push(L.breedIntro(localized(sample, language).breed));
  }
  if (discipline) {
    const filtered = pool.filter((h) => h.disciplineCategory === discipline);
    if (filtered.length > 0) {
      pool = filtered;
      if (!breed) intro.push(L.disciplineIntro[discipline]);
    }
  }
  if (budget) {
    const priceOf = (h: HorseRecord) => (budget.currency === 'USD' ? h.priceUsd : h.priceKgs);
    const label = budget.currency === 'USD' ? `$${formatNumber(budget.amount)}` : `${formatNumber(budget.amount)} ${language === 'en' ? 'KGS' : 'сом'}`;
    const within = pool.filter((h) => priceOf(h) <= budget.amount);
    if (within.length === 0) {
      const cheapest = [...pool].sort((a, b) => a.priceUsd - b.priceUsd)[0];
      return L.budgetNone(label, shortLine(cheapest, currency, language));
    }
    pool = within;
    intro.push(L.budgetIntro(label));
  }

  if (breed || discipline || budget) {
    const sorted = [...pool].sort((a, b) => a.priceUsd - b.priceUsd);
    return [intro.join(' '), ...sorted.map((h) => shortLine(h, currency, language))].join('\n');
  }

  if (intents.has('catalog')) {
    return [L.listIntro(HORSES.length), ...HORSES.map((h) => shortLine(h, currency, language))].join('\n');
  }

  // Topic answers win over the generic price list: "what is included in the price?"
  // asks about documents, not prices.
  const answers: string[] = [];
  if (intents.has('documents')) answers.push(L.documents);
  if (intents.has('delivery')) answers.push(L.delivery);
  if (intents.has('viewing')) answers.push(L.viewing);
  if (intents.has('farm')) answers.push(L.farm);
  if (answers.length > 0) return answers.join('\n\n');

  if (intents.has('price')) {
    const sorted = [...HORSES].sort((a, b) => a.priceUsd - b.priceUsd);
    return [L.priceIntro, ...sorted.map((h) => shortLine(h, currency, language))].join('\n');
  }

  if (intents.has('thanks')) return L.thanks;
  if (intents.has('greeting')) return L.greeting;
  return L.fallback;
}
