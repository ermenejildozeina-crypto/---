import { ExternalLink, MapPin } from 'lucide-react';
import { useState } from 'react';
import type { Language, TranslationDictionary } from '../data/i18n';

interface StudLocationMapProps {
  t: TranslationDictionary;
  language: Language;
}

type MapMode = 'roadmap' | 'terrain' | 'hybrid';

const ESTATE_QUERY =
  'Kichi-Jargylchak, Jeti-Oguz District, Issyk-Kul Region, Kyrgyzstan';

// Google Maps "t" parameter for the keyless embed: m = roadmap, p = terrain, h = hybrid.
const MAP_TYPE_PARAM: Record<MapMode, string> = {
  roadmap: 'm',
  terrain: 'p',
  hybrid: 'h',
};

const DIRECTIONS_HREF = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ESTATE_QUERY)}`;

function buildEmbedSrc(mode: MapMode, language: Language): string {
  const params = new URLSearchParams({
    q: ESTATE_QUERY,
    t: MAP_TYPE_PARAM[mode],
    z: '12',
    hl: language,
    output: 'embed',
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

export function StudLocationMap({ t, language }: StudLocationMapProps) {
  const [mapTypeId, setMapTypeId] = useState<MapMode>('terrain');

  return (
    <div className="mt-14 pt-12 border-t border-[#F7F6F3]/12 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-[#C4A67A]">
            {t.map.kicker}
          </p>
          <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F6F3] leading-tight text-balance">
            {t.map.title}
          </h3>
          <p className="text-sm text-[#B5AFA5] leading-relaxed">
            {t.map.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-end shrink-0">
          <div
            role="group"
            aria-label={t.map.kicker}
            className="inline-flex p-1 bg-[#211F1C] border border-[#F7F6F3]/15 rounded-sm"
          >
            {(['terrain', 'roadmap', 'hybrid'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMapTypeId(mode)}
                aria-pressed={mapTypeId === mode}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
                  mapTypeId === mode
                    ? 'bg-[#8C6D46] text-[#F7F6F3]'
                    : 'text-[#B5AFA5] hover:text-[#F7F6F3]'
                }`}
              >
                {t.map.viewModes[mode]}
              </button>
            ))}
          </div>

          <a
            href={DIRECTIONS_HREF}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#181715] bg-[#F7F6F3] hover:bg-[#E5E2DC] rounded-sm transition-colors whitespace-nowrap"
          >
            <span>{t.map.openDirectionsLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="border border-[#F7F6F3]/15 rounded-sm overflow-hidden bg-[#211F1C]">
        <iframe
          key={`${mapTypeId}-${language}`}
          title={t.map.title}
          src={buildEmbedSrc(mapTypeId, language)}
          className="block w-full h-[380px] sm:h-[440px] border-0 bg-[#181715]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />

        <div className="px-4 sm:px-6 py-3.5 bg-[#211F1C] border-t border-[#F7F6F3]/12 flex flex-wrap items-center justify-between gap-3 text-xs text-[#B5AFA5]">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#C4A67A] shrink-0" aria-hidden="true" />
            <span>{t.contact.addressValue}</span>
          </div>
          <div className="flex items-center gap-4 font-mono tabular-nums text-[11px] text-[#9E978C]">
            <span>{t.map.elevationBadge}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
