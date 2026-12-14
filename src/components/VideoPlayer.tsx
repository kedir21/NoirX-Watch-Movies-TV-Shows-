import React from 'react';
import { getEmbedUrl } from '../services/streaming';
import { VideoSource } from '../types';

interface VideoPlayerProps {
  tmdbId: number;
  season?: number;
  episode?: number;
  progress?: number;
  source?: VideoSource;
}

export function VideoPlayer({
  tmdbId,
  season,
  episode,
  progress,
  source = 'vidstuck',
}: VideoPlayerProps) {
  const mediaType = season && episode ? 'tv' : 'movie';
  if (source === 'moviebox') {
    return (
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800 flex items-center justify-center text-xs text-white/60 px-4 text-center">
        Use fullscreen playback to resolve MovieBox MP4 streams and subtitles.
      </div>
    );
  }

  const embedUrl = getEmbedUrl(source, mediaType, tmdbId, season || 1, episode || 1, {
    autoplay: true,
    progress,
    color: 'FFFFFF',
    nextEpisode: true,
    episodeSelector: true,
    autoplayNextEpisode: true,
  });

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
