import React, { useState, useEffect } from 'react';
import { Play, Plus, Check, Share2, Loader2, ArrowLeft } from 'lucide-react';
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

  useEffect(() => {
    const historyEntry = history.find((h) => h.item.id === id);
    if (mediaType === 'tv' && historyEntry?.season) {
      setCurrentSeason(historyEntry.season);
    } else {
      setCurrentSeason(1);
    }
  }, [id, mediaType]);

  useEffect(() => {
    let isMounted = true;
    async function loadMedia() {
      setLoading(true);
      try {
        const [det, c, sim] = await Promise.all([
          fetchMediaDetails(mediaType, id),
          fetchMediaCredits(mediaType, id),
          fetchSimilarMedia(mediaType, id),
        ]);

        if (isMounted) {
          setDetails(det);
          setCast(c);
          setSimilar(sim);
          setLoading(false);
        }
      } catch (err) {
        console.error(err);
        if (isMounted) setLoading(false);
      }
    }
    loadMedia();
    return () => {
      isMounted = false;
    };
  }, [mediaType, id]);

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

  if (loading || !details) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-white animate-spin" />
        <p className="text-xs text-white/45 tracking-wide">Loading title...</p>
      </div>
    );
  }

  const title = details.title || details.name || 'Untitled';
  const logoUrl = getTitleLogoUrl(details);
  const releaseDate = details.release_date || details.first_air_date || '';
  const releaseYear = releaseDate ? releaseDate.slice(0, 4) : '';
  const runtime = details.runtime || details.episode_run_time?.[0];
  const cert = getCertification(details) || (mediaType === 'tv' ? 'SERIES' : 'FILM');
  const isBookmarked = isInWatchlist(details.id);
  const historyMatch = history.find((h) => h.item.id === details.id);
  const resumeSeason = historyMatch?.season || currentSeason || 1;
  const resumeEpisode = historyMatch?.episode || 1;
  const activeSourceMeta = VIDEO_SOURCES.find((s) => s.id === videoSource) || VIDEO_SOURCES[0];

  return (
    <div className="min-h-screen bg-[#0a0a0a] pb-16">
      {/* Fullscreen Hero Header */}
      <section className="relative min-h-[78vh] w-full overflow-hidden bg-[#0a0a0a] flex flex-col justify-between">
        <img
          src={getBackdropUrl(details.backdrop_path, 'original')}
          alt={title}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        <div className="hero-fade absolute inset-0" />
        <div className="hero-bottom absolute inset-x-0 bottom-0 h-56" />

        {/* Back Button */}
        <div className="relative z-10 px-6 md:px-12 pt-24">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-4 py-2 text-xs text-white/85 backdrop-blur-md hover:bg-white/15 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
        </div>

        {/* Hero Title & Actions */}
        <div className="relative z-10 px-6 pb-14 md:px-12 pt-12 max-w-2xl">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={title}
              className="mb-5 max-h-28 w-auto max-w-md object-contain drop-shadow-2xl"
            />
          ) : (
            <h1 className="mb-4 font-script text-5xl sm:text-7xl leading-none text-white drop-shadow-2xl">
              {title}
            </h1>
          )}

          {/* Metadata Chips */}
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-white/70">
            {details.vote_average > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs text-white">
                ★ {details.vote_average.toFixed(1)}
              </span>
            )}
            {releaseYear && <span>{releaseYear}</span>}
            {runtime ? <span>{runtime}m</span> : null}
            {details.number_of_seasons ? (
              <span>
                {details.number_of_seasons} {details.number_of_seasons === 1 ? 'Season' : 'Seasons'}
              </span>
            ) : null}
            <span className="rounded-md border border-white/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
              {cert}
            </span>
            {(details.genres || []).slice(0, 3).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  navigate({
                    type: mediaType === 'tv' ? 'tv' : 'movies',
                    genreId: g.id,
                  })
                }
                className="rounded-full bg-white/8 px-2.5 py-0.5 text-xs hover:bg-white/15 transition cursor-pointer"
              >
                {g.name}
              </button>
            ))}
          </div>

          {details.tagline && (
            <p className="mb-2 text-xs italic text-white/55">“{details.tagline}”</p>
          )}

          <p className="mb-5 text-sm leading-relaxed text-white/75 line-clamp-4">
            {details.overview || 'No synopsis available for this title.'}
          </p>

          {/* Video Source Selector Before Play */}
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <span className="text-[10px] uppercase tracking-[0.2em] text-white/45">
              Video Source
            </span>
            <div className="inline-flex items-center rounded-full border border-white/15 bg-black/55 p-0.5 backdrop-blur-md">
              {VIDEO_SOURCES.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setVideoSource(src.id)}
                  className={`rounded-full px-3.5 py-1 text-xs transition cursor-pointer ${
                    videoSource === src.id
                      ? 'bg-white text-black font-medium'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  {src.name}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-white/40">{activeSourceMeta.tagline}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleWatchNow(resumeSeason, resumeEpisode)}
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black hover:bg-white/90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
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
              className={`inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition cursor-pointer ${
                isBookmarked
                  ? 'border-white bg-white text-black'
                  : 'border-white/15 bg-white/10 text-white backdrop-blur-md hover:bg-white/15'
              }`}
            >
              {isBookmarked ? <Check size={16} /> : <Plus size={16} />}
              <span>{isBookmarked ? 'In Watchlist' : 'Watchlist'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share link"
              title="Copy link"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md hover:bg-white/15 transition cursor-pointer"
            >
              <Share2 size={15} />
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Sections */}
      <div className="relative z-10 flex flex-col gap-12 pt-6">
        {/* TV Show Seasons & Episodes */}
        {mediaType === 'tv' && details.number_of_seasons && (
          <section className="px-5 md:px-10">
            <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
                  <span className="inline-block h-3 w-px bg-white/70" />
                  <span>{activeSourceMeta.name} Stream</span>
                </p>
                <h2 className="font-display text-2xl font-semibold text-white">Episodes</h2>
              </div>

              <select
                value={currentSeason}
                onChange={(e) => setCurrentSeason(parseInt(e.target.value, 10))}
                className="rounded-full border border-white/10 bg-[#141414] px-4 py-2 text-xs font-medium text-white focus:outline-none focus:border-white/30 cursor-pointer"
              >
                {Array.from({ length: details.number_of_seasons }).map((_, i) => (
                  <option key={i + 1} value={i + 1} className="bg-[#141414]">
                    Season {i + 1}
                  </option>
                ))}
              </select>
            </div>

            {episodesLoading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-white/45">
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Loading episodes...</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(seasonData?.episodes || []).map((ep) => {
                  const isLastWatched =
                    historyMatch?.season === currentSeason &&
                    historyMatch?.episode === ep.episode_number;

                  return (
                    <button
                      type="button"
                      key={ep.id}
                      onClick={() => handleWatchNow(currentSeason, ep.episode_number)}
                      className={`group text-left rounded-2xl border p-3 flex gap-3 transition cursor-pointer ${
                        isLastWatched
                          ? 'border-white bg-white/10'
                          : 'border-white/8 bg-[#141414] hover:border-white/25'
                      }`}
                    >
                      <div className="relative w-28 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
                        <img
                          src={
                            ep.still_path
                              ? `https://image.tmdb.org/t/p/w300${ep.still_path}`
                              : getPosterUrl(details.poster_path, 'w300')
                          }
                          alt={ep.name}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black">
                            <Play size={12} className="fill-black ml-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-[11px] text-white/45">
                          <span>Episode {ep.episode_number}</span>
                          {ep.runtime ? <span>{ep.runtime}m</span> : null}
                        </div>
                        <h3 className="mt-0.5 truncate text-sm font-medium text-white">
                          {ep.name || `Episode ${ep.episode_number}`}
                        </h3>
                        <p className="mt-1 line-clamp-2 text-xs text-white/45">
                          {ep.overview || `Stream in fullscreen on ${activeSourceMeta.name}.`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Details & Cast */}
        <section className="px-5 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8 items-start">
            {/* Poster & Facts */}
            <div className="rounded-2xl border border-white/8 bg-[#141414] p-4 space-y-4">
              <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-white/5 poster-shadow">
                <img
                  src={getPosterUrl(details.poster_path, 'w500')}
                  alt={title}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="space-y-2 text-xs pt-1">
                <div className="flex justify-between py-1 border-b border-white/8">
                  <span className="text-white/45">Status</span>
                  <span className="text-white">{details.status || 'Released'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/8">
                  <span className="text-white/45">Language</span>
                  <span className="text-white uppercase">
                    {details.original_language || 'EN'}
                  </span>
                </div>
                {details.budget ? (
                  <div className="flex justify-between py-1 border-b border-white/8">
                    <span className="text-white/45">Budget</span>
                    <span className="text-white">${(details.budget / 1000000).toFixed(1)}M</span>
                  </div>
                ) : null}
                {details.revenue ? (
                  <div className="flex justify-between py-1 border-b border-white/8">
                    <span className="text-white/45">Box Office</span>
                    <span className="text-white">${(details.revenue / 1000000).toFixed(1)}M</span>
                  </div>
                ) : null}
                <div className="flex justify-between py-1">
                  <span className="text-white/45">Source</span>
                  <span className="text-white">{activeSourceMeta.name}</span>
                </div>
              </div>
            </div>

            {/* Cast Row */}
            <div className="min-w-0 space-y-6">
              {cast.length > 0 && (
                <div>
                  <p className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.22em] text-white/40">
                    <span className="inline-block h-3 w-px bg-white/70" />
                    <span>Credits</span>
                  </p>
                  <h2 className="mb-4 font-display text-2xl font-semibold text-white">Cast</h2>

                  <div className="row-scroll flex gap-4 pb-2">
                    {cast.slice(0, 16).map((actor) => (
                      <div key={actor.id} className="w-24 shrink-0 text-center">
                        <div className="mx-auto mb-2 h-20 w-20 overflow-hidden rounded-full border border-white/10 bg-white/5">
                          <img
                            src={getActorAvatar(actor.profile_path)}
                            alt={actor.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <p className="truncate text-xs font-medium text-white">{actor.name}</p>
                        <p className="truncate text-[11px] text-white/45">{actor.character}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(details.production_companies || []).length > 0 && (
                <div className="rounded-2xl border border-white/8 bg-[#141414] p-5">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-white/40 mb-2">
                    Production
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(details.production_companies || []).map((c) => (
                      <span
                        key={c.id}
                        className="rounded-full bg-white/8 px-3 py-1 text-xs text-white/75"
                      >
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Similar Titles */}
        {similar.length > 0 && (
          <MediaRow kicker="More like this" title="Similar Titles" items={similar} />
        )}
      </div>
    </div>
  );
};
