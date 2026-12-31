import React, { useState, useEffect } from 'react';
import { Play, Plus, Check, Share2, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchMediaDetails,
  fetchMediaCredits,
  fetchSimilarMedia,
  fetchSeasonEpisodes,
  getPosterUrl,
  getBackdropUrl,
  getActorAvatar,
  getTitleLogoUrl,
  getCertification,
} from '../services/tmdb';
import { VIDEO_SOURCES } from '../services/streaming';
import { CastMember, MediaItem, Season } from '../types';
import { MediaRow } from '../components/MediaRow';

interface MediaDetailPageProps {
  mediaType: 'movie' | 'tv';
  id: number;
}

export const MediaDetailPage: React.FC<MediaDetailPageProps> = ({ mediaType, id }) => {
  const { navigate, addToWatchlist, isInWatchlist, history, showToast, videoSource, setVideoSource } =
    useApp();

  const [details, setDetails] = useState<MediaItem | null>(null);
  const [cast, setCast] = useState<CastMember[]>([]);
  const [similar, setSimilar] = useState<MediaItem[]>([]);
  const [currentSeason, setCurrentSeason] = useState(1);
  const [seasonData, setSeasonData] = useState<Season | null>(null);
  const [loading, setLoading] = useState(true);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const historyEntry = history.find((h) => h.item.id === id);
    if (mediaType === 'tv' && historyEntry?.season) {
      setCurrentSeason(historyEntry.season);
    } else {
      setCurrentSeason(1);
    }
  }, [id, mediaType]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadMedia() {
      setLoading(true);
      try {
        const [det, c, sim] = await Promise.all([
          fetchMediaDetails(mediaType, id, { signal: controller.signal }),
          fetchMediaCredits(mediaType, id),
          fetchSimilarMedia(mediaType, id),
        ]);

        if (!controller.signal.aborted) {
          setDetails(det);
          setCast(c);
          setSimilar(sim);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadMedia();
    return () => {
      controller.abort();
    };
  }, [mediaType, id, reloadNonce]);

  useEffect(() => {
    if (mediaType !== 'tv') return;
    let isMounted = true;
    async function loadEpisodes() {
      setEpisodesLoading(true);
      const data = await fetchSeasonEpisodes(id, currentSeason);
      if (isMounted) {
        setSeasonData(data);
        setEpisodesLoading(false);
      }
    }
    loadEpisodes();
    return () => {
      isMounted = false;
    };
  }, [mediaType, id, currentSeason]);

  const handleWatchNow = (seasonNum = 1, episodeNum = 1) => {
    navigate({
      type: 'watch',
      mediaType,
      id,
      season: mediaType === 'tv' ? seasonNum : undefined,
      episode: mediaType === 'tv' ? episodeNum : undefined,
      source: videoSource,
    });
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast('Link copied', 'success');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0a]">
        <div className="relative h-[62vh] sm:h-[70vh] w-full bg-white/[0.03] animate-pulse">
          <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#0a0a0a] to-transparent" />
          <div className="absolute bottom-10 left-5 sm:left-8 md:left-12 right-5 max-w-xl space-y-4">
            <div className="h-10 sm:h-14 w-2/3 rounded-lg bg-white/[0.06]" />
            <div className="h-4 w-1/2 rounded bg-white/[0.05]" />
            <div className="h-14 w-full rounded bg-white/[0.04]" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 w-36 rounded-full bg-white/[0.08]" />
              <div className="h-11 w-28 rounded-full bg-white/[0.05]" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!details) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-sm text-white/70">Unable to load title details from TMDB right now.</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="min-h-[40px] rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-white/90 transition cursor-pointer"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="min-h-[40px] rounded-full border border-white/15 px-5 py-2 text-xs font-medium text-white/80 hover:bg-white/10 transition cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>
    );
  }

  const title = details.title || details.name || 'Untitled';
  const logoUrl = getTitleLogoUrl(details);
  const releaseDate = details.release_date || details.first_air_date || '';
  const releaseYear = releaseDate ? releaseDate.slice(0, 4) : '';
  const runtime = details.runtime || details.episode_run_time?.[0];
  const cert = getCertification(details) || (mediaType === 'tv' ? 'Series' : 'Film');
  const isBookmarked = isInWatchlist(details.id);
  const historyMatch = history.find((h) => h.item.id === details.id);
  const resumeSeason = historyMatch?.season || currentSeason || 1;
  const resumeEpisode = historyMatch?.episode || 1;
  const activeSourceMeta = VIDEO_SOURCES.find((s) => s.id === videoSource) || VIDEO_SOURCES[0];

  const metaParts: React.ReactNode[] = [];
  if (details.vote_average > 0) {
    metaParts.push(
      <span key="rating" className="text-white font-medium tabular-nums">
        ★ {details.vote_average.toFixed(1)}
      </span>
    );
  }
  if (releaseYear) {
    metaParts.push(
      <span key="year" className="tabular-nums">
        {releaseYear}
      </span>
    );
  }
  if (runtime) {
    metaParts.push(
      <span key="runtime" className="tabular-nums">
        {runtime}m
      </span>
    );
  }
  if (details.number_of_seasons) {
    metaParts.push(
      <span key="seasons" className="tabular-nums">
        {details.number_of_seasons} {details.number_of_seasons === 1 ? 'Season' : 'Seasons'}
      </span>
    );
  }
  if (cert) {
    metaParts.push(<span key="cert">{cert}</span>);
  }

  const productionNames = (details.production_companies || [])
    .slice(0, 4)
    .map((c) => c.name)
    .join(', ');

  const factItems: { label: string; value: string }[] = [
    { label: 'Status', value: details.status || 'Released' },
    { label: 'Language', value: (details.original_language || 'en').toUpperCase() },
  ];
  if (details.budget && details.budget > 0) {
    factItems.push({ label: 'Budget', value: `$${(details.budget / 1000000).toFixed(1)}M` });
  }
  if (details.revenue && details.revenue > 0) {
    factItems.push({ label: 'Box office', value: `$${(details.revenue / 1000000).toFixed(1)}M` });
  }
  if (productionNames) {
    factItems.push({ label: 'Production', value: productionNames });
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] pb-20">
      {/* Minimal Cinematic Hero */}
      <section className="relative min-h-[64vh] sm:min-h-[70vh] lg:min-h-[76vh] w-full overflow-hidden bg-[#0a0a0a] flex flex-col justify-between">
        <img
          src={getBackdropUrl(details.backdrop_path, 'original')}
          alt={title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="hero-fade absolute inset-0" />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />
        <div className="hero-bottom absolute inset-x-0 bottom-0 h-56 sm:h-64" />

        {/* Back Control */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-12 pt-20 sm:pt-24">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm text-white/75 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-md pr-2 cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
        </div>

        {/* Title, Quiet Metadata, Source & Primary Actions */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-12 pb-10 sm:pb-12 pt-16 sm:pt-20">
          <div className="max-w-2xl">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="mb-4 max-h-20 sm:max-h-24 md:max-h-28 w-auto max-w-[260px] sm:max-w-sm md:max-w-md object-contain drop-shadow-2xl"
              />
            ) : (
              <h1 className="mb-3 font-display text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white text-balance leading-[1.05]">
                {title}
              </h1>
            )}

            {/* Unboxed Inline Metadata */}
            <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-white/65">
              {metaParts.map((node, index) => (
                <React.Fragment key={index}>
                  {index > 0 && (
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                  )}
                  {node}
                </React.Fragment>
              ))}
              {(details.genres || []).slice(0, 3).map((g) => (
                <React.Fragment key={g.id}>
                  <span aria-hidden="true" className="text-white/25">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate({
                        type: mediaType === 'tv' ? 'tv' : 'movies',
                        genreId: g.id,
                      })
                    }
                    className="text-white/65 hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {g.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {details.tagline && (
              <p className="mb-2 text-xs sm:text-sm italic text-white/50">{details.tagline}</p>
            )}

            <p className="mb-6 max-w-prose text-sm sm:text-[15px] leading-relaxed text-white/75 line-clamp-3 sm:line-clamp-4">
              {details.overview || 'No synopsis available for this title.'}
            </p>

            {/* Clean Action Row */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleWatchNow(resumeSeason, resumeEpisode)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-white/90 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play size={16} className="fill-black" />
                <span>
                  {mediaType === 'tv' && historyMatch
                    ? `Watch S${resumeSeason} E${resumeEpisode}`
                    : 'Watch now'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => addToWatchlist(details)}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
                  isBookmarked
                    ? 'border-white/30 bg-white/15 text-white'
                    : 'border-white/15 bg-black/40 text-white/90 backdrop-blur-md hover:bg-white/10'
                }`}
              >
                {isBookmarked ? <Check size={16} /> : <Plus size={16} />}
                <span>{isBookmarked ? 'Saved' : 'Watchlist'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Copy share link"
                title="Copy link"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white/80 backdrop-blur-md hover:bg-white/10 hover:text-white transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
              >
                <Share2 size={15} />
              </button>

              {/* Minimal Source Switcher */}
              <div
                role="group"
                aria-label="Video source"
                className="inline-flex min-h-[40px] items-center rounded-full border border-white/10 bg-black/45 p-1 backdrop-blur-md sm:ml-1"
              >
                {VIDEO_SOURCES.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setVideoSource(src.id)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                      videoSource === src.id
                        ? 'bg-white text-black'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {src.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="relative z-10 flex flex-col gap-12 sm:gap-14 pt-6 sm:pt-8">
        {/* Minimal Hairline Key Details Strip */}
        <section className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-12">
          <div className="border-t border-white/10 pt-6 grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-x-10 gap-y-4">
            {factItems.map((fact) => (
              <div key={fact.label} className="min-w-0">
                <p className="text-xs text-white/40">{fact.label}</p>
                <p className="mt-0.5 text-sm text-white/90 tabular-nums truncate">
                  {fact.value}
                </p>
              </div>
            ))}
            <div className="min-w-0">
              <p className="text-xs text-white/40">Source</p>
              <p className="mt-0.5 text-sm text-white/90 truncate">{activeSourceMeta.name}</p>
            </div>
          </div>
        </section>

        {/* TV Episodes */}
        {mediaType === 'tv' && details.number_of_seasons ? (
          <section className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-12">
            <div className="mb-5 flex items-center justify-between gap-4 border-b border-white/10 pb-4">
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                Episodes
              </h2>

              <select
                aria-label="Select season"
                value={currentSeason}
                onChange={(e) => setCurrentSeason(parseInt(e.target.value, 10))}
                className="min-h-[40px] rounded-full border border-white/15 bg-[#121212] px-4 py-1.5 text-xs sm:text-sm font-medium text-white focus:outline-none focus:border-white/40 cursor-pointer"
              >
                {Array.from({ length: details.number_of_seasons }).map((_, i) => (
                  <option key={i + 1} value={i + 1} className="bg-[#121212]">
                    Season {i + 1}
                  </option>
                ))}
              </select>
            </div>

            {episodesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex gap-3.5 py-2 animate-pulse">
                    <div className="w-28 sm:w-32 aspect-video rounded-lg bg-white/[0.06] shrink-0" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3 w-16 rounded bg-white/[0.05]" />
                      <div className="h-4 w-3/4 rounded bg-white/[0.07]" />
                      <div className="h-3 w-full rounded bg-white/[0.04]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-2">
                {(seasonData?.episodes || []).map((ep) => {
                  const isLastWatched =
                    historyMatch?.season === currentSeason &&
                    historyMatch?.episode === ep.episode_number;

                  return (
                    <button
                      type="button"
                      key={ep.id}
                      onClick={() => handleWatchNow(currentSeason, ep.episode_number)}
                      className={`group text-left rounded-xl p-2.5 flex items-start gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
                        isLastWatched ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="relative w-28 sm:w-32 aspect-video rounded-lg overflow-hidden bg-white/[0.05] shrink-0">
                        <img
                          src={
                            ep.still_path
                              ? `https://image.tmdb.org/t/p/w300${ep.still_path}`
                              : getPosterUrl(details.poster_path, 'w300')
                          }
                          alt={ep.name || `Episode ${ep.episode_number}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black">
                            <Play size={12} className="fill-black ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 py-0.5">
                        <p className="text-xs text-white/45 tabular-nums">
                          E{String(ep.episode_number).padStart(2, '0')}
                          {ep.runtime ? ` · ${ep.runtime}m` : ''}
                          {isLastWatched ? ' · Last watched' : ''}
                        </p>
                        <h3 className="mt-0.5 truncate text-sm font-medium text-white">
                          {ep.name || `Episode ${ep.episode_number}`}
                        </h3>
                        {ep.overview && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/45">
                            {ep.overview}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {/* Cast Row */}
        {cast.length > 0 && (
          <section className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 md:px-12">
            <h2 className="mb-5 font-display text-xl sm:text-2xl font-semibold text-white">
              Cast
            </h2>
            <div className="row-scroll flex gap-5 sm:gap-6 pb-2">
              {cast.slice(0, 16).map((actor) => (
                <div key={actor.id} className="w-20 sm:w-24 shrink-0">
                  <div className="mb-2.5 aspect-square w-20 sm:w-24 overflow-hidden rounded-full bg-white/[0.06]">
                    <img
                      src={getActorAvatar(actor.profile_path)}
                      alt={actor.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <p className="truncate text-xs sm:text-[13px] font-medium text-white">
                    {actor.name}
                  </p>
                  {actor.character && (
                    <p className="truncate text-[11px] sm:text-xs text-white/45">
                      {actor.character}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Similar Titles */}
        {similar.length > 0 && (
          <div className="w-full max-w-[1440px] mx-auto">
            <MediaRow kicker="More like this" title="Similar Titles" items={similar} />
          </div>
        )}
      </div>
    </div>
  );
};
