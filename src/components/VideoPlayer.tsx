import React from 'react';
import { getEmbedUrl } from '../services/streaming';
import { VideoSource } from '../types';

interface VideoPlayerProps {
  tmdbId: number;
  season?: number;
  episode?: number;
  source?: VideoSource;
}

export function VideoPlayer({
  tmdbId,
  season,
  episode,
  source = 'bingeapi',
}: VideoPlayerProps) {
  const mediaType = season && episode ? 'tv' : 'movie';
  const embedUrl = getEmbedUrl(source, mediaType, tmdbId, season || 1, episode || 1);

  return (
    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800">
      <iframe
        src={embedUrl}
        width="100%"
        height="100%"
        className="w-full h-full border-0"
        allowFullScreen
        allow="encrypted-media; autoplay *; fullscreen *"
        title="Noir X Player"
      />
    </div>
  );
}
