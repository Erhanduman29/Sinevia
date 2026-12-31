import { useState, useEffect, useMemo } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import {
  X, Calendar, Clock, Star, Film, Tv, PlayCircle, ExternalLink, Search,
  User, Users, Sparkles, StickyNote, SlidersHorizontal, Youtube, Layers,
  Building2, Tag, Edit2, CheckCircle2, Play, Pause, Timer, Zap, Lock, History,
  Info, MessageSquare, MonitorPlay, Repeat,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp, getMovieTimerInfo, getRewatchTimerInfo } from '../context/AppContext';
import { getRewatchCooldown, formatRewatchRemaining, resolvePreviousWatch } from '../lib/rewatch';
import { useVisibleNow } from '../hooks/useVisibleNow';
import { roundHalfRating } from '../lib/rating';
import { normalizeActionLabel, resolveActionUrl } from '../lib/actionBridge';
import { ratingBgClass, formatDateShort, formatDateTime, getNextUnwatchedEpisode } from '../lib/utils';
import RatingModal from './RatingModal';
import type { Movie, Series, Episode, WatchHistoryItem } from '../types';
import { handleImgFallback } from '../lib/selectors';

export type DetailModalTarget =
  | { type: 'movie'; data: Movie; historyItem?: WatchHistoryItem; rewatch?: boolean }
  | { type: 'series'; data: Series; historyItem?: WatchHistoryItem; rewatch?: boolean };

/** Hızlı Aksiyon Köprüsü şablon ikonları (lucide adı → bileşen). */
const QUICK_ACTION_ICONS: Record<string, LucideIcon> = {
  ExternalLink, Play, Search, Info, Film, Tv, Youtube, PlayCircle,
  MessageSquare, MonitorPlay, Star, Layers,
};

interface MediaDetailModalProps {
  target: DetailModalTarget;
  onClose: () => void;
  /** Arkadaş tavsiyesinden geldiyse gönderenin verdiği puan (violet rozet gösterilir). */
  senderRating?: number | null;
}

export default function MediaDetailModal({ target, onClose, senderRating }: MediaDetailModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(onClose);
  const {
    data: appData, startWatchingMovie, togglePauseWatchingMovie,
    cancelWatchingMovie, canRateMovieWithTimer, watchMovie, watchEpisode, updateHistoryRating,
    startRewatchingMovie, togglePauseRewatchingMovie, cancelRewatchingMovie,
    canRateRewatchWithTimer, rewatchMovie,
  } = useApp();

  const [isMainNoteExpanded, setIsMainNoteExpanded] = useState(false);
  const [expandedEpNotes, setExpandedEpNotes] = useState<Set<string>>(new Set());

  const [ratingModalConfig, setRatingModalConfig] = useState<{
    title: string;
    subtitle: string;
    initialRating?: number | null;
    initialNote?: string;
    initialDetailedRating?: Record<string, number>;
    initialReviewTags?: string[];
    initialIsPastWatch?: boolean;
    allowPastWatch?: boolean;
    onSubmit: (rating: number, note: string, detailedRating?: Record<string, number>, reviewTags?: string[], isPastWatch?: boolean) => void;
  } | null>(null);

  const isMovie = target.type === 'movie';
  const liveMovie = isMovie ? (appData.movies.find((m) => m.id === target.data.id) || (target.data as Movie)) : null;
  const liveSeries = !isMovie ? (appData.series.find((s) => s.id === target.data.id) || (target.data as Series)) : null;
  const liveHistoryItem = target.historyItem ? (appData.history.find((h) => h.id === target.historyItem!.id) || target.historyItem) : undefined;

  // Sayaç tiki yalnızca sekme görünürken ve bir sayaç (normal ya da tekrar izleme) aktifken çalışır.
  const timerActive = Boolean(
    isMovie && liveMovie && ((!liveMovie.watched && liveMovie.startedAt) || liveMovie.rewatchStartedAt)
  );
  const nowMs = useVisibleNow(timerActive);

  // YENİ: Film haftalık planda kayıtlı mı kontrol et
  const isPlanned = useMemo(() => {
    if (!isMovie || !liveMovie) return false;
    return (appData.weeklyPlan || []).some(p => p.movieId === liveMovie.id);
  }, [isMovie, liveMovie, appData.weeklyPlan]);

  const title = isMovie ? liveMovie!.title : liveSeries!.title;
  const year = isMovie ? liveMovie!.year : liveSeries!.year;
  const posterUrl = isMovie ? liveMovie!.posterUrl : liveSeries!.posterUrl;
  const overview = isMovie ? liveMovie!.overview : liveSeries!.overview;
  const genres = isMovie ? liveMovie!.genres : liveSeries!.genres;
  const runtime = isMovie ? liveMovie!.runtime : undefined;
  const actualRuntime = isMovie ? (liveHistoryItem?.actualRuntime ?? liveMovie!.actualRuntime) : undefined;
  const directorsOrCreators = isMovie ? liveMovie!.directors : liveSeries!.creators;
  const cast = isMovie ? liveMovie!.cast : liveSeries!.cast;
  const studios = isMovie ? liveMovie!.studios : liveSeries!.studios;
  const keywords = isMovie ? liveMovie!.keywords : liveSeries!.keywords;

  const isPastWatchMovie = Boolean(
    isMovie && (liveHistoryItem?.isPastWatch || liveMovie?.isPastWatch)
  );
  const isInPastQueue = Boolean(isMovie && !liveMovie?.watched && liveMovie?.inPastQueue);

  const nextEpisodeToWatch = !isMovie && liveSeries ? getNextUnwatchedEpisode(liveSeries.episodes) : null;

  const displayRating = liveHistoryItem
    ? liveHistoryItem.rating
    : isMovie
    ? liveMovie!.rating
    : (() => {
        const ratedEps = liveSeries!.episodes.filter((e) => e.rating !== null);
        if (ratedEps.length === 0) return null;
        const avg = ratedEps.reduce((sum, e) => sum + (e.rating || 0), 0) / ratedEps.length;
        return Math.round(avg * 10) / 10;
      })();

  const revivedAutopsy = isMovie ? liveMovie?.lastRevivedAutopsy : liveSeries?.lastRevivedAutopsy;
  const displayNote = liveHistoryItem ? liveHistoryItem.note : isMovie ? liveMovie!.note : '';
  const detailedRating = liveHistoryItem ? liveHistoryItem.detailedRating : isMovie ? liveMovie!.detailedRating : undefined;
  const reviewTags = liveHistoryItem ? liveHistoryItem.reviewTags : isMovie ? liveMovie!.reviewTags : undefined;
  const watchedAt = liveHistoryItem ? liveHistoryItem.watchedAt : isMovie ? liveMovie!.watchedAt : null;
  const collectionName = isMovie && liveMovie!.collectionId ? appData.collections.find((c) => c.id === liveMovie!.collectionId)?.name : undefined;

  const timerInfo = isMovie && liveMovie && !liveMovie.watched && liveMovie.startedAt ? getMovieTimerInfo(liveMovie, nowMs) : null;
  const rewatchTimerInfo = isMovie && liveMovie?.rewatchStartedAt ? getRewatchTimerInfo(liveMovie, nowMs) : null;
  const rewatchCooldown = isMovie && liveMovie && !rewatchTimerInfo ? getRewatchCooldown(appData.history, liveMovie.id, nowMs, appData.archivedStats) : null;
  const isPastForRewatch = Boolean(isMovie && (liveHistoryItem?.isPastWatch || liveHistoryItem?.rewatchedFromPast || liveMovie?.isPastWatch));
  const movieHistory = useMemo(() => {
    if (!isMovie || !liveMovie) return [] as WatchHistoryItem[];
    return appData.history
      .filter((h) => (h.kind === 'movie' || h.type === 'movie') && (h.itemId === liveMovie.id || h.id === liveMovie.id))
      .sort((a, b) => new Date(a.watchedAt).getTime() - new Date(b.watchedAt).getTime());
  }, [isMovie, liveMovie, appData.history]);
  const firstWatch = movieHistory[0];
  const duelRating = isMovie && liveMovie?.calibratedScore != null ? roundHalfRating(liveMovie.calibratedScore) : null;
  const anotherTimerActive = isMovie && liveMovie ? appData.movies.some((m) => m.id !== liveMovie.id && ((!m.watched && m.startedAt) || m.rewatchStartedAt)) : false;
  const isRewatchFlow = Boolean(isMovie && (target.rewatch || liveMovie?.rewatchStartedAt));
  const isRewatchContext = Boolean(isMovie && (liveHistoryItem?.isRewatch || isRewatchFlow));
  const previousWatchInfo = (() => {
    if (!isMovie || !liveMovie || !isRewatchContext) return null;
    if (liveHistoryItem?.isRewatch) {
      return resolvePreviousWatch(liveHistoryItem, appData.history, liveMovie, appData.archivedStats);
    }
    const prevRating = liveHistoryItem?.rating ?? liveMovie.rating;
    if (prevRating == null || !Number.isFinite(prevRating)) return null;
    return {
      rating: prevRating,
      watchedAt: liveHistoryItem?.watchedAt ?? liveMovie.watchedAt ?? undefined,
    };
  })();

  // Hızlı Aksiyon Köprüsü — kullanıcının tanımladığı harici şablonlar.
  // targetScope filtresi (film/dizi/tümü) + resolveActionUrl (null → disabled).
  const actionScope = isMovie ? ('movie' as const) : ('series' as const);
  const mediaForActions = isMovie ? liveMovie : liveSeries;
  const quickActions = (appData.externalActions || [])
    .filter((t) => t.targetScope === 'all' || t.targetScope === actionScope)
    .map((t) => ({ tpl: t, href: mediaForActions ? resolveActionUrl(t.urlTemplate, mediaForActions) : null }))
    .sort((a, b) => Number(!!b.tpl.isPrimary) - Number(!!a.tpl.isPrimary));

  const toggleEpNote = (epId: string) => {
    setExpandedEpNotes((prev) => {
      const next = new Set(prev);
      if (next.has(epId)) next.delete(epId);
      else next.add(epId);
      return next;
    });
  };

  const handleOpenMovieRating = () => {
    if (!liveMovie) return;
    if (isRewatchFlow) {
      // Sayaç opsiyonel: yalnızca başlatıldıysa süre şartı uygulanır.
      if (liveMovie.rewatchStartedAt && !canRateRewatchWithTimer(liveMovie.id)) return;
    } else if (!liveMovie.watched && !liveHistoryItem && !canRateMovieWithTimer(liveMovie.id)) {
      return;
    }

    setRatingModalConfig({
      title: liveMovie.title,
      subtitle: liveMovie.year ? `Çıkış Yılı: ${liveMovie.year}` : 'Film',
      initialRating: isRewatchFlow ? liveMovie.rating : liveHistoryItem ? liveHistoryItem.rating : liveMovie.rating,
      initialNote: isRewatchFlow ? liveMovie.note : liveHistoryItem ? liveHistoryItem.note : liveMovie.note,
      initialDetailedRating: isRewatchFlow ? liveMovie.detailedRating : liveHistoryItem ? liveHistoryItem.detailedRating : liveMovie.detailedRating,
      initialReviewTags: isRewatchFlow ? liveMovie.reviewTags : liveHistoryItem ? liveHistoryItem.reviewTags : liveMovie.reviewTags,
      initialIsPastWatch: isRewatchFlow ? false : Boolean(liveHistoryItem?.isPastWatch || liveMovie.isPastWatch || liveMovie.inPastQueue),
      allowPastWatch: !isRewatchFlow,
      onSubmit: (r, n, dr, tags, isPast) => {
        if (isRewatchFlow) {
          rewatchMovie(liveMovie.id, r, n, dr, tags);
        } else if (liveHistoryItem) {
          updateHistoryRating(liveHistoryItem.id, r, n, dr, tags, isPast);
        } else if (liveMovie.watched) {
          const hist = appData.history.find((h) => (h.itemId === liveMovie.id || h.id === liveMovie.id) && (h.kind === 'movie' || h.type === 'movie'));
          if (hist) updateHistoryRating(hist.id, r, n, dr, tags, isPast);
          else watchMovie(liveMovie.id, r, n, dr, tags, isPast);
        } else {
          watchMovie(liveMovie.id, r, n, dr, tags, isPast);
        }
        setRatingModalConfig(null);
        onClose();
      },
    });
  };

  const handleOpenEpisodeRating = (ep: Episode, isAlreadyWatched: boolean) => {
    if (!liveSeries) return;
    setRatingModalConfig({
      title: liveSeries.title,
      subtitle: `${ep.season}. Sezon ${ep.episode}. Bölüm ${isAlreadyWatched ? '(Puanı Düzenle)' : ''}`,
      initialRating: ep.rating,
      initialNote: ep.note,
      initialDetailedRating: ep.detailedRating,
      initialReviewTags: ep.reviewTags,
      allowPastWatch: false,
      onSubmit: (r, n, dr, tags) => {
        if (isAlreadyWatched) {
          const hist = appData.history.find((h) => h.itemId === ep.id || h.id === ep.id);
          if (hist) updateHistoryRating(hist.id, r, n, dr, tags);
          else watchEpisode(liveSeries.id, ep.id, r, n, dr, tags);
        } else {
          watchEpisode(liveSeries.id, ep.id, r, n, dr, tags);
        }
        setRatingModalConfig(null);
        onClose();
      },
    });
  };

  const handleOpenHistoryItemRating = () => {
    if (!liveHistoryItem) return;
    const isHistMovie = liveHistoryItem.kind === 'movie' || liveHistoryItem.type === 'movie';
    setRatingModalConfig({
      title: liveHistoryItem.title,
      subtitle: liveHistoryItem.season != null ? `${liveHistoryItem.season}. Sezon ${liveHistoryItem.episode}. Bölüm (Puanı Düzenle)` : 'Puanı Düzenle',
      initialRating: liveHistoryItem.rating,
      initialNote: liveHistoryItem.note,
      initialDetailedRating: liveHistoryItem.detailedRating,
      initialReviewTags: liveHistoryItem.reviewTags,
      initialIsPastWatch: Boolean(liveHistoryItem.isPastWatch || liveMovie?.isPastWatch),
      allowPastWatch: isHistMovie,
      onSubmit: (r, n, dr, tags, isPast) => {
        updateHistoryRating(liveHistoryItem.id, r, n, dr, tags, isPast);
        setRatingModalConfig(null);
        onClose();
      },
    });
  };

  const getWatchLinks = () => {
    const links: { href: string; text: string; logo: string | null; icon: any; isTrailer?: boolean }[] = [];
    const trailerQuery = encodeURIComponent(`${title} ${year || ''} official trailer fragman`);
    links.push({ href: `https://www.youtube.com/results?search_query=${trailerQuery}`, text: 'Fragmanı İzle', logo: null, icon: Youtube, isTrailer: true });

    const customUrl = isMovie ? liveMovie!.customUrl : liveSeries!.customUrl;
    const watchProviders = isMovie ? liveMovie!.watchProviders : liveSeries!.watchProviders;
    const imdbId = isMovie ? liveMovie!.imdbId : liveSeries!.imdbId;

    if (customUrl) links.push({ href: customUrl, text: 'Özel Kaynak', logo: null, icon: ExternalLink });

    if (watchProviders && watchProviders.length > 0) {
      watchProviders.slice(0, 3).forEach((provider) => {
        let finalHref = provider.link || '';
        const pName = provider.providerName.toLowerCase();
        if (pName.includes('netflix')) finalHref = `https://www.netflix.com/search?q=${encodeURIComponent(title)}`;
        else if (pName.includes('amazon') || pName.includes('prime')) finalHref = `https://www.primevideo.com/search/ref=atv_sr_sug_1?phrase=${encodeURIComponent(title)}`;
        else if (pName.includes('disney')) finalHref = `https://www.disneyplus.com/search?q=${encodeURIComponent(title)}`;
        else if (pName.includes('blutv')) finalHref = `https://www.blutv.com/arama?q=${encodeURIComponent(title)}`;
        else if (pName.includes('mubi')) finalHref = `https://mubi.com/tr/search?query=${encodeURIComponent(title)}`;
        else if (pName.includes('apple')) finalHref = `https://tv.apple.com/tr/search?q=${encodeURIComponent(title)}`;
        links.push({ href: finalHref, text: provider.providerName, logo: provider.logoUrl, icon: PlayCircle });
      });
    }

    const searchSuffix = isMovie ? 'İzle' : 'dizi izle';
    const searchQuery = encodeURIComponent(`${title} ${year || ''} ${searchSuffix}`);
    links.push({ href: `https://www.google.com/search?q=${searchQuery}`, text: "Google'da Bul", logo: null, icon: Search });

    if (appData.altWatchTemplate && (imdbId || appData.altWatchTemplate.includes('{slug}') || appData.altWatchTemplate.includes('{title}'))) {
      const charMap: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
      const slug = title.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, (match) => charMap[match]).replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const finalAltHref = appData.altWatchTemplate.replace('{imdb}', imdbId || '').replace('{slug}', slug).replace('{title}', encodeURIComponent(title)).replace('{year}', year || '');
      links.push({ href: finalAltHref, text: 'İzle', logo: null, icon: PlayCircle });
    }
    return links;
  };

  const watchLinks = getWatchLinks();
  const watchedEpisodes = !isMovie && liveSeries ? [...liveSeries.episodes].filter((e) => e.watched).sort((a, b) => (a.season === b.season ? a.episode - b.episode : a.season - b.season)) : [];

  return (
    <div
      className="mdm-root fixed inset-0 z-[120] flex items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Künye"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`mdm-surface relative w-full overflow-hidden flex flex-col ${senderRating != null ? 'mdm-surface--recommended' : ''}`}
      >
        {/* ÜST BAR — Künye etiketi + sağ üstte sabit kapatma */}
        <div className="mdm-topbar">
          <div className="mdm-topbar-left">
            <span className="mdm-kicker">Künye</span>
            <span className="mdm-kicker-dot" aria-hidden="true" />
            <span className="mdm-type">
              {isMovie ? <Film size={11} /> : <Tv size={11} />}
              {isMovie ? 'Film' : 'Dizi'}
            </span>
            {isMovie && movieHistory.length > 1 && (
              <span className="mdm-rewatch-chip">
                <Repeat size={10} /> {movieHistory.length}. izleme
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            data-snd="close"
            aria-label="Kapat"
            title="Kapat"
            className="mdm-close"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mdm-body custom-scrollbar">
          {/* HERO — afiş + kimlik + puan */}
          <div className="mdm-hero">
            <div className="mdm-poster">
              {posterUrl ? (
                <img loading="lazy" decoding="async" src={posterUrl} alt={title} onError={handleImgFallback} />
              ) : (
                <div className="mdm-poster-empty">
                  {isMovie ? <Film size={28} /> : <Tv size={28} />}
                  <span>Afiş Yok</span>
                </div>
              )}
            </div>

            <div className="mdm-hero-main">
              <div className="mdm-headline">
                <div className="mdm-headline-text">
                  {(collectionName || isPastWatchMovie || isInPastQueue || senderRating != null || revivedAutopsy) && (
                    <div className="mdm-badges">
                      {collectionName && (
                        <span className="mdm-badge mdm-badge--gold">
                          <Layers size={10} /> {collectionName}
                        </span>
                      )}
                      {isPastWatchMovie && (
                        <span className="mdm-badge mdm-badge--violet">
                          <History size={10} /> Daha Önce İzlendi
                        </span>
                      )}
                      {isInPastQueue && (
                        <span className="mdm-badge mdm-badge--violet">
                          <History size={10} /> Önceden İzlenenler Sırasında
                        </span>
                      )}
                      {senderRating != null && (
                        <span className="mdm-badge mdm-badge--violet">
                          <Star size={10} className="fill-current" /> Tavsiye Edenin Puanı: {senderRating}/10
                        </span>
                      )}
                      {revivedAutopsy && (
                        <span className="mdm-badge mdm-badge--amber">
                          <History size={10} /> İptal edilen DNF
                        </span>
                      )}
                    </div>
                  )}

                  <h2 className="mdm-title">{title}</h2>

                  {directorsOrCreators && directorsOrCreators.length > 0 && (
                    <p className="mdm-byline">
                      <span>{isMovie ? 'Yönetmen' : 'Yaratıcı'}</span>
                      {directorsOrCreators.slice(0, 2).join(', ')}
                    </p>
                  )}

                  {revivedAutopsy && (revivedAutopsy.note || (revivedAutopsy.reasons && revivedAutopsy.reasons.length > 0)) && (
                    <p className="mdm-revived-note">
                      İptal edilen DNF notu: {[revivedAutopsy.reasons?.join(', '), revivedAutopsy.note].filter(Boolean).join(' — ')}
                    </p>
                  )}
                  {liveHistoryItem && liveHistoryItem.season != null && (
                    <div className="mdm-episode-badge">
                      İzlenen: {liveHistoryItem.season}. Sezon {liveHistoryItem.episode}. Bölüm
                    </div>
                  )}
                </div>

                {displayRating !== null && displayRating !== undefined && (
                  <div className="mdm-score-wrap">
                    <div className={`mdm-score ${ratingBgClass(displayRating)}`}>
                      <Star size={13} className="fill-current" />
                      <span>{isMovie ? roundHalfRating(displayRating).toFixed(1) : displayRating}</span>
                      <small>/10</small>
                    </div>
                    <span className="mdm-score-label">
                      {!isMovie && !liveHistoryItem ? 'ORTALAMA PUAN' : 'SENİN PUANIN'}
                    </span>
                    {isMovie && duelRating !== null && displayRating !== null && Math.abs(duelRating - roundHalfRating(displayRating)) >= 0.5 && (
                      <span className="mdm-duel">Düello: {duelRating.toFixed(1)}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="mdm-meta">
                {year && (
                  <span><Calendar size={12} />{year}</span>
                )}
                {runtime && (
                  <span><Clock size={12} />{runtime} dk</span>
                )}
                {isMovie && !isPastWatchMovie && actualRuntime && runtime && actualRuntime < runtime && (
                  <span className="mdm-meta--success">
                    <Zap size={12} />{actualRuntime} dk'da bitti (+{runtime - actualRuntime} dk)
                  </span>
                )}
                {!isMovie && liveSeries && (
                  <span><Tv size={12} />{watchedEpisodes.length}/{liveSeries.episodes.length} Bölüm</span>
                )}
                {watchedAt && !isPastWatchMovie && (
                  <span className="mdm-meta--success">
                    <Sparkles size={12} />{liveHistoryItem ? formatDateTime(watchedAt) : formatDateShort(watchedAt)}
                  </span>
                )}
              </div>

              {genres && genres.length > 0 && (
                <div className="mdm-genres">
                  {genres.map((g) => (
                    <span key={g}>{g}</span>
                  ))}
                </div>
              )}

              {reviewTags && reviewTags.length > 0 && (
                <div className="mdm-tags">
                  {reviewTags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* AKSİYON ŞERİDİ */}
          {isMovie && liveMovie && (
            <div className="mdm-actionbar">
              {isRewatchFlow && rewatchTimerInfo && (
                <div className="mdm-timer mdm-timer--sky">
                  <Timer size={14} className={rewatchTimerInfo.isPaused ? 'text-amber-400' : 'animate-pulse'} />
                  <span className="mdm-timer-num">{rewatchTimerInfo.formattedRemaining}</span>
                  <button
                    type="button"
                    onClick={() => togglePauseRewatchingMovie(liveMovie.id)}
                    title={rewatchTimerInfo.isPaused ? 'Devam Et' : 'Duraklat'}
                    className="mdm-timer-btn"
                  >
                    {rewatchTimerInfo.isPaused ? <Play size={12} className="fill-current" /> : <Pause size={12} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => cancelRewatchingMovie(liveMovie.id)}
                    title="Sayacı İptal Et"
                    className="mdm-timer-btn mdm-timer-btn--cancel"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}

              {isRewatchFlow && !rewatchTimerInfo && (
                <button
                  type="button"
                  onClick={() => startRewatchingMovie(liveMovie.id, isPastForRewatch)}
                  disabled={anotherTimerActive}
                  title={anotherTimerActive ? 'Başka bir filmin sayacı açık!' : 'İsterseniz tekrar izleme sayacını başlatın'}
                  className="mdm-btn mdm-btn--sky"
                >
                  {anotherTimerActive ? <Lock size={13} /> : <Play size={13} className="fill-current" />}
                  Sayaç Başlat
                </button>
              )}

              {!isRewatchFlow && !liveMovie.watched && !liveHistoryItem && (
                isPlanned ? (
                  <div
                    title="Bu film haftalık planda. Puanlamak veya izlemek için Planlayıcı sekmesine gidin."
                    className="mdm-btn mdm-btn--locked"
                  >
                    <Lock size={12} /> Takvime Planlandı
                  </div>
                ) : timerInfo ? (
                  <div className="mdm-timer mdm-timer--emerald">
                    <Timer size={14} className={timerInfo.isPaused ? 'text-amber-400' : 'animate-pulse'} />
                    <span className="mdm-timer-num">{timerInfo.formattedRemaining}</span>
                    <button
                      type="button"
                      onClick={() => togglePauseWatchingMovie(liveMovie.id)}
                      title={timerInfo.isPaused ? 'Devam Et' : 'Duraklat'}
                      className="mdm-timer-btn"
                    >
                      {timerInfo.isPaused ? <Play size={12} className="fill-current" /> : <Pause size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => cancelWatchingMovie(liveMovie.id)}
                      title="Sayacı İptal Et"
                      className="mdm-timer-btn mdm-timer-btn--cancel"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startWatchingMovie(liveMovie.id, false)}
                    disabled={anotherTimerActive}
                    title={anotherTimerActive ? 'Başka bir filmin sayacı açık!' : 'Geri Sayımı Başlat'}
                    className="mdm-btn mdm-btn--emerald"
                  >
                    {anotherTimerActive ? <Lock size={13} /> : <Play size={13} className="fill-current" />}
                    Başlat
                  </button>
                )
              )}

              {!isPlanned && (
                <button
                  type="button"
                  onClick={handleOpenMovieRating}
                  disabled={
                    (rewatchTimerInfo && !rewatchTimerInfo.canRateWithTimer) ||
                    (!isRewatchFlow && !liveMovie.watched && !liveHistoryItem && Boolean(timerInfo && !timerInfo.canRateWithTimer))
                  }
                  className={`mdm-btn ${
                    liveMovie.watched || liveHistoryItem || isRewatchFlow
                      ? 'mdm-btn--gold-ghost'
                      : 'mdm-btn--primary'
                  }`}
                >
                  {rewatchTimerInfo ? (
                    rewatchTimerInfo.canRateWithTimer ? (
                      <><CheckCircle2 size={13} /> Bitir &amp; Puanla</>
                    ) : (
                      <><Lock size={13} /> Kilitli ({rewatchTimerInfo.minRequiredMins - rewatchTimerInfo.elapsedMins} dk)</>
                    )
                  ) : isRewatchFlow ? (
                    <><CheckCircle2 size={13} /> Bitir &amp; Puanla</>
                  ) : liveMovie.watched || liveHistoryItem ? (
                    <><Edit2 size={13} /> Puanı / Notu Düzenle</>
                  ) : timerInfo && !timerInfo.canRateWithTimer ? (
                    <><Lock size={13} /> Kilitli ({timerInfo.minRequiredMins - timerInfo.elapsedMins} dk)</>
                  ) : (
                    <><Star size={14} className="fill-current" /> Puanla</>
                  )}
                </button>
              )}

              {liveMovie.watched && !rewatchTimerInfo && !isRewatchFlow && (
                <button
                  type="button"
                  onClick={() => startRewatchingMovie(liveMovie.id, isPastForRewatch)}
                  disabled={!isPastForRewatch && Boolean(rewatchCooldown && !rewatchCooldown.canRewatch)}
                  title={
                    !isPastForRewatch && rewatchCooldown && !rewatchCooldown.canRewatch
                      ? `Tekrar izlemek için ${formatRewatchRemaining(rewatchCooldown.remainingMs)} kaldı`
                      : 'Filmi tekrar izle'
                  }
                  className="mdm-btn mdm-btn--sky"
                >
                  <Repeat size={13} /> Tekrar İzle
                </button>
              )}
            </div>
          )}

          {isMovie && liveMovie && liveMovie.watched && !rewatchTimerInfo && !isRewatchFlow && !isPastForRewatch && rewatchCooldown && !rewatchCooldown.canRewatch && rewatchCooldown.lastWatchedAt && (
            <p className="mdm-cooldown">
              Son izleme {formatDateTime(rewatchCooldown.lastWatchedAt)}
              {rewatchCooldown.fromArchive ? ' (arşiv)' : ''} · {formatRewatchRemaining(rewatchCooldown.remainingMs)} kaldı
            </p>
          )}

          {/* DİZİ AKSİYONLARI */}
          {!isMovie && (
            <div className="mdm-actionbar">
              {liveHistoryItem && (
                <button
                  type="button"
                  onClick={handleOpenHistoryItemRating}
                  className="mdm-btn mdm-btn--azure-ghost"
                >
                  <Edit2 size={13} /> Bölüm Puanını Düzenle
                </button>
              )}
              {liveSeries && nextEpisodeToWatch && (
                <button
                  type="button"
                  onClick={() => handleOpenEpisodeRating(nextEpisodeToWatch, false)}
                  className="mdm-btn mdm-btn--azure"
                >
                  <Star size={14} className="fill-current" />
                  Sıradaki: S{nextEpisodeToWatch.season} B{nextEpisodeToWatch.episode} Puanla
                </button>
              )}
              {liveSeries && !nextEpisodeToWatch && liveSeries.episodes.length > 0 && (
                <div className="mdm-btn mdm-btn--done">
                  <CheckCircle2 size={14} /> Tüm Bölümler Puanlandı
                </div>
              )}
            </div>
          )}

          {/* TEKRAR İZLEME — önceki seans izi */}
          {isMovie && (isRewatchContext || movieHistory.length > 1) && (
            <section className="mdm-rewatch">
              <div className="mdm-rewatch-head">
                <span className="mdm-label mdm-label--sky">
                  <Repeat size={12} /> Tekrar İzleme
                  {movieHistory.length > 1 ? ` · ${movieHistory.length}. seans` : ''}
                </span>
                {isRewatchFlow && <span className="mdm-rewatch-live">AKTİF</span>}
              </div>
              {previousWatchInfo ? (
                <div className="mdm-rewatch-prev">
                  <div className="mdm-rewatch-rating">
                    <span>Önceki İzleme</span>
                    <b>★ {roundHalfRating(previousWatchInfo.rating).toFixed(1)}</b>
                  </div>
                  {previousWatchInfo.watchedAt && (
                    <div className="mdm-rewatch-date">
                      {formatDateTime(previousWatchInfo.watchedAt)}
                      {previousWatchInfo.fromArchive ? ' · Arşiv kaydı' : ''}
                    </div>
                  )}
                  {previousWatchInfo.note && (
                    <p className="mdm-rewatch-note">"{previousWatchInfo.note}"</p>
                  )}
                  {previousWatchInfo.reviewTags && previousWatchInfo.reviewTags.length > 0 && (
                    <div className="mdm-rewatch-tags">
                      {previousWatchInfo.reviewTags.slice(0, 4).map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              ) : firstWatch ? (
                <div className="mdm-rewatch-prev">
                  <div className="mdm-rewatch-rating">
                    <span>İlk İzleme</span>
                    {firstWatch.rating != null && <b>★ {roundHalfRating(firstWatch.rating).toFixed(1)}</b>}
                  </div>
                  <div className="mdm-rewatch-date">{formatDateShort(firstWatch.watchedAt)}</div>
                  {firstWatch.note && <p className="mdm-rewatch-note">"{firstWatch.note}"</p>}
                </div>
              ) : null}
            </section>
          )}

          {/* KONU & ÖZET */}
          <section className="mdm-overview">
            <div className="mdm-label">Konu &amp; Özet</div>
            {overview ? (
              <p>{overview}</p>
            ) : (
              <p className="mdm-overview-empty">
                Bu yapım için henüz bir özet bilgisi bulunmuyor. Filmler/Diziler sayfasındaki "Eksikleri Tamamla" butonunu kullanarak TMDB verilerini çekebilirsin.
              </p>
            )}
          </section>

          {/* İZLEME / KAYNAK LİNKLERİ */}
          <div className="mdm-links">
            {watchLinks.map((link, idx) => {
              const Icon = link.icon;
              if (link.isTrailer) {
                return (
                  <a key={idx} href={link.href} target="_blank" rel="noopener noreferrer" className="mdm-link mdm-link--trailer">
                    <Icon size={13} /> {link.text}
                  </a>
                );
              }
              return (
                <a key={idx} href={link.href} target="_blank" rel="noopener noreferrer" className="mdm-link">
                  {link.logo ? (
                    <img loading="lazy" decoding="async" src={link.logo} alt={link.text} className="mdm-link-logo" onError={handleImgFallback} />
                  ) : (
                    <Icon size={13} />
                  )}
                  {link.text}
                </a>
              );
            })}
          </div>

          {quickActions.length > 0 && (
            <div className="mdm-quick">
              <div className="mdm-label">Hızlı Aksiyonlar</div>
              <div className="mdm-quick-row">
                {quickActions.map(({ tpl, href }) => {
                  const Icon = QUICK_ACTION_ICONS[tpl.icon] || ExternalLink;
                  if (!href) {
                    return (
                      <span key={tpl.id} title="Eksik bilgi (örn. tmdbId)" aria-disabled="true" className="mdm-link mdm-link--disabled">
                        <Icon size={13} /> {normalizeActionLabel(tpl.label)}
                      </span>
                    );
                  }
                  const primary = !!tpl.isPrimary;
                  return (
                    <a
                      key={tpl.id}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`${normalizeActionLabel(tpl.label)} — yeni sekmede açılır`}
                      className={`mdm-link ${primary ? 'mdm-link--primary' : ''}`}
                    >
                      <Icon size={13} />
                      {normalizeActionLabel(tpl.label)}
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* NOTLAR & KRİTER ANALİZİ */}
          {(displayNote || (detailedRating && Object.keys(detailedRating).length > 0)) && (
            <div className="mdm-grid">
              {displayNote && (
                <section
                  onClick={() => setIsMainNoteExpanded(!isMainNoteExpanded)}
                  title={isMainNoteExpanded ? 'Küçültmek için tıkla' : 'Tamamını okumak için tıkla'}
                  className="mdm-card mdm-note"
                >
                  <div className="mdm-card-head">
                    <span className="mdm-label mdm-label--gold">
                      <StickyNote size={13} /> Kişisel İnceleme &amp; Notun
                    </span>
                    <span className="mdm-note-toggle">{isMainNoteExpanded ? 'Küçült' : 'Büyüt'}</span>
                  </div>
                  <p className={isMainNoteExpanded ? 'is-expanded' : ''}>"{displayNote}"</p>
                </section>
              )}

              {detailedRating && Object.keys(detailedRating).length > 0 && (
                <section className="mdm-card">
                  <div className="mdm-card-head">
                    <span className="mdm-label mdm-label--azure">
                      <SlidersHorizontal size={13} /> Detaylı Kriter Analizi
                    </span>
                  </div>
                  <div className="mdm-criteria">
                    {Object.entries(detailedRating).map(([critId, score]) => {
                      const critObj = appData.criteria?.find((c) => c.id === critId);
                      const critName = critObj ? critObj.name : critId;
                      const pct = Math.min(100, Math.max(0, (Number(score) / 10) * 100));
                      return (
                        <div key={critId} className="mdm-crit">
                          <div className="mdm-crit-row">
                            <span>{critName}</span>
                            <b>{score} / 10</b>
                          </div>
                          <div className="mdm-crit-bar">
                            <i style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* EKİP & KÜNYE BİLGİLERİ */}
          {((directorsOrCreators && directorsOrCreators.length > 0) || (cast && cast.length > 0) || (studios && studios.length > 0) || (keywords && keywords.length > 0)) && (
            <div className="mdm-grid">
              {directorsOrCreators && directorsOrCreators.length > 0 && (
                <section className="mdm-card">
                  <div className="mdm-label">
                    <User size={12} /> {isMovie ? 'Yönetmen' : 'Yaratıcı / Yönetmen'}
                  </div>
                  <div className="mdm-pills">
                    {directorsOrCreators.map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                </section>
              )}

              {studios && studios.length > 0 && (
                <section className="mdm-card">
                  <div className="mdm-label">
                    <Building2 size={12} /> Yapımcı Stüdyo
                  </div>
                  <div className="mdm-pills mdm-pills--soft">
                    {studios.map((s) => (
                      <span key={s}>{s}</span>
                    ))}
                  </div>
                </section>
              )}

              {cast && cast.length > 0 && (
                <section className="mdm-card mdm-card--wide">
                  <div className="mdm-label">
                    <Users size={12} /> Başrol Oyuncuları
                  </div>
                  <div className="mdm-pills mdm-pills--soft">
                    {cast.map((actor) => (
                      <span key={actor}>{actor}</span>
                    ))}
                  </div>
                </section>
              )}

              {keywords && keywords.length > 0 && (
                <section className="mdm-card mdm-card--wide">
                  <div className="mdm-label">
                    <Tag size={12} /> Temalar &amp; Etiketler
                  </div>
                  <div className="mdm-keywords">
                    {keywords.slice(0, 15).map((kw) => (
                      <span key={kw}>#{kw}</span>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* İZLENEN BÖLÜMLER */}
          {!isMovie && watchedEpisodes.length > 0 && (
            <section className="mdm-episodes">
              <div className="mdm-label mdm-label--azure">
                <Tv size={13} /> İzlenen Bölümler &amp; Notların ({watchedEpisodes.length})
              </div>
              <div className="mdm-episode-grid">
                {watchedEpisodes.map((ep) => {
                  const isEpExpanded = expandedEpNotes.has(ep.id);
                  return (
                    <div key={ep.id} className="mdm-episode">
                      <div className="mdm-episode-top">
                        <span>{ep.season}. Sezon {ep.episode}. Bölüm</span>
                        <div className="mdm-episode-tools">
                          {ep.rating !== null && (
                            <span className={`mdm-episode-rate ${ratingBgClass(ep.rating)}`}>{ep.rating}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEpisodeRating(ep, true)}
                            className="mdm-episode-edit"
                            title="Bu Bölümün Puanını / Notunu Düzenle"
                          >
                            <Edit2 size={11} />
                          </button>
                        </div>
                      </div>

                      {ep.reviewTags && ep.reviewTags.length > 0 && (
                        <div className="mdm-episode-tags">
                          {ep.reviewTags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </div>
                      )}

                      {ep.note && (
                        <p
                          onClick={() => toggleEpNote(ep.id)}
                          title={isEpExpanded ? 'Küçültmek için tıkla' : 'Tamamını okumak için tıkla'}
                          className={`mdm-episode-note ${isEpExpanded ? 'is-expanded' : ''}`}
                        >
                          "{ep.note}"
                        </p>
                      )}
                      {ep.watchedAt && <div className="mdm-episode-date">{formatDateShort(ep.watchedAt)}</div>}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {ratingModalConfig && (
        <div onClick={(e) => e.stopPropagation()}>
          <RatingModal
            title={ratingModalConfig.title}
            subtitle={ratingModalConfig.subtitle}
            initialRating={ratingModalConfig.initialRating}
            initialNote={ratingModalConfig.initialNote}
            initialDetailedRating={ratingModalConfig.initialDetailedRating}
            initialReviewTags={ratingModalConfig.initialReviewTags}
            initialIsPastWatch={ratingModalConfig.initialIsPastWatch}
            allowPastWatch={ratingModalConfig.allowPastWatch}
            onRate={(rating, note, detailedRating, reviewTags, isPastWatch) => {
              ratingModalConfig.onSubmit(rating, note, detailedRating, reviewTags, isPastWatch);
            }}
            onClose={() => setRatingModalConfig(null)}
          />
        </div>
      )}
    </div>
  );
}
