import React, { useEffect, useState } from 'react';
import { MediaItem } from '../types';
import {
  STREAMING_PROVIDERS,
  fetchProviderItems,
  fetchWatchProviders,
} from '../services/tmdb';
import { MediaRow } from './MediaRow';

interface ProvidersRowProps {
  mediaType: 'movie' | 'tv';
}

export const ProvidersRow: React.FC<ProvidersRowProps> = ({ mediaType }) => {
  const [selectedProviderId, setSelectedProviderId] = useState<number>(STREAMING_PROVIDERS[0].id);
  const [logos, setLogos] = useState<Record<number, string>>({});
  const [items, setItems] = useState<MediaItem[]>([]);

  const selectedProviderName =
    STREAMING_PROVIDERS.find((p) => p.id === selectedProviderId)?.name || 'Netflix';

  useEffect(() => {
    fetchWatchProviders(mediaType).then(setLogos);
  }, [mediaType]);

  useEffect(() => {
    fetchProviderItems(mediaType, selectedProviderId).then(setItems);
  }, [mediaType, selectedProviderId]);

  return (
    <div>
      <section className="px-5 md:px-10">
        <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
          <span className="inline-block h-3 w-px bg-white/70" />
          <span>Where to watch</span>
        </p>
        <h2 className="mb-5 font-display text-2xl font-semibold text-white">
          Streaming providers
        </h2>

        <div className="row-scroll flex gap-3 pb-2">
          {STREAMING_PROVIDERS.map((provider) => {
            const active = selectedProviderId === provider.id;
            return (
              <button
                key={provider.id}
                type="button"
                title={provider.name}
                onClick={() => setSelectedProviderId(provider.id)}
                className={`flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border transition cursor-pointer ${
                  active ? 'border-white bg-white/10' : 'border-white/8 bg-white/5 hover:border-white/25'
                }`}
              >
                {logos[provider.id] ? (
                  <img
                    src={logos[provider.id]}
                    alt={provider.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="px-1 text-center text-[10px] font-medium text-white/75">
                    {provider.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="mt-8">
        <MediaRow
          kicker={`Popular ${mediaType === 'tv' ? 'shows' : 'movies'} on ${selectedProviderName}`}
          title={mediaType === 'tv' ? 'Popular Shows' : 'Popular Movies'}
          items={items}
        />
      </div>
    </div>
  );
};
