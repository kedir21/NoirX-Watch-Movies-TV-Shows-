import React from 'react';

interface VideoPlayerProps {
  tmdbId: number;
  season?: number;
  episode?: number;
}

export function VideoPlayer({ tmdbId, season, episode }: VideoPlayerProps) {
  const embedUrl =
    season && episode
      ? `https://framextv.cc/embed/${tmdbId}/${season}/${episode}`
      : `https://framextv.cc/embed/${tmdbId}`;

  return (
    <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800">
      <iframe
        src={embedUrl}
        className="w-full h-full border-0"
        allowFullScreen
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        title="Noir X Player"
      />
    </div>
  );
}
