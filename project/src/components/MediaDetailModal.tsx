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
      className="fixed inset-0 z-[120] flex items-center justify-center p-0 sm:p-6 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Yapım detayı"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-4xl h-[100dvh] sm:h-auto bg-ink-900/95 rounded-none sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-none sm:max-h-[min(90dvh,100%)] animate-fade-in-up pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:pt-0 sm:pb-0 ${senderRating != null ? 'border-0 sm:border border-gold-500/40' : 'border-0 sm:border border-ink-700/80'}`}
      >
        {posterUrl && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20">
            <img loading="lazy" decoding="async" src={posterUrl} alt="" className="w-full h-full object-cover blur-3xl scale-125 saturate-150"  onError={handleImgFallback}/>
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-900/80 to-transparent" />
          </div>
        )}

        <button
          onClick={onClose}
          className="sv-tap fixed top-3 right-3 sm:top-4 sm:right-4 z-40 w-10 h-10 rounded-full bg-ink-950/90 hover:bg-ink-800 text-ink-200 hover:text-white border border-ink-700/80 flex items-center justify-center transition-all hover:scale-110 shadow-lg"
          title="Kapat"
        >
          <X size={18} />
        </button>

        <div className="relative z-10 flex-1 overflow-y-auto p-4 pt-14 sm:p-8 sm:pt-8 space-y-5 sm:space-y-6 custom-scrollbar">
          <div className="flex flex-col md:flex-row gap-4 sm:gap-6 items-center md:items-start">
            <div className="w-32 sm:w-48 md:w-52 aspect-[2/3] flex-shrink-0 rounded-2xl overflow-hidden bg-ink-950 border-2 border-ink-700/60 shadow-2xl relative group">
              {posterUrl ? (
                <img loading="lazy" decoding="async" src={posterUrl} alt={title} className="w-full h-full object-cover"  onError={handleImgFallback}/>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-ink-600 gap-2">
                  {isMovie ? <Film size={40} /> : <Tv size={40} />}
                  <span className="text-xs font-medium">Afiş Yok</span>
                </div>
              )}
              <div className="absolute top-2 left-2 bg-black/75 backdrop-blur-md text-white text-[9px] sm:text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-lg border border-white/10 flex items-center gap-1">
                {isMovie ? <Film size={10} className="text-gold-400" /> : <Tv size={10} className="text-azure-400" />}
                {isMovie ? 'Film' : 'Dizi'}
              </div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col text-center md:text-left w-full">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 sm:gap-4 pr-0 md:pr-10">
                <div>
                  <div className="flex items-center justify-center md:justify-start gap-1.5 flex-wrap mb-1.5">
                    {collectionName && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gold-400 bg-gold-500/10 border border-gold-500/30 px-2.5 py-0.5 rounded-full">
                        <Layers size={11} /> {collectionName}
                      </span>
                    )}
                    {isPastWatchMovie && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-300 bg-violet-500/20 border border-violet-500/35 px-2.5 py-0.5 rounded-full">
                        <History size={11} /> Daha Önce İzlendi
                      </span>
                    )}
                    {isInPastQueue && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-300 bg-violet-500/15 border border-violet-500/30 px-2.5 py-0.5 rounded-full">
                        <History size={11} /> Önceden İzlenenler Sırasında
                      </span>
                    )}
                    {senderRating != null && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-300 bg-violet-500/20 border border-violet-500/35 px-2.5 py-0.5 rounded-full">
                        <Star size={11} className="fill-current" /> Tavsiye Edenin Puanı: {senderRating}/10
                      </span>
                    )}
                    {revivedAutopsy && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                        <History size={11} /> İptal edilen DNF
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-3xl font-black text-ink-50 tracking-tight leading-tight">{title}</h2>
                  {revivedAutopsy && (revivedAutopsy.note || (revivedAutopsy.reasons && revivedAutopsy.reasons.length > 0)) && (
                    <p className="mt-1.5 text-[11px] sm:text-xs text-amber-200/70 italic">
                      İptal edilen DNF notu: {[revivedAutopsy.reasons?.join(', '), revivedAutopsy.note].filter(Boolean).join(' — ')}
                    </p>
                  )}
                  {liveHistoryItem && liveHistoryItem.season != null && (
                    <div className="mt-1.5 inline-block text-xs font-bold text-azure-300 bg-azure-500/20 border border-azure-500/30 px-2.5 py-1 rounded-lg">
                      İzlenen: {liveHistoryItem.season}. Sezon {liveHistoryItem.episode}. Bölüm
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center md:items-end gap-2 flex-shrink-0 mx-auto md:mx-0">
                  {displayRating !== null && displayRating !== undefined && (
                    <div className="flex flex-col items-center md:items-end">
                      <div className={`flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-2xl font-black text-lg sm:text-xl shadow-lg ${ratingBgClass(displayRating)}`}>
                        <Star size={18} className="fill-current" />
                        <span>{isMovie ? roundHalfRating(displayRating).toFixed(1) : displayRating}</span>
                        <span className="text-xs opacity-75 font-bold">/ 10</span>
                      </div>
                      <span className="text-[10px] text-ink-400 mt-1 font-semibold uppercase tracking-wider">
                        {!isMovie && !liveHistoryItem ? 'Ortalama Puan' : 'Senin Puanın'}
                      </span>
                      {isRewatchContext && previousWatchInfo && (
                        <span
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-[color:var(--line-2,var(--border-dim))] text-[10px] font-bold uppercase tracking-wider text-ink-400"
                          title={
                            previousWatchInfo.watchedAt
                              ? `Önceki izleme: ${formatDateTime(previousWatchInfo.watchedAt)}`
                              : 'Önceki izleme'
                          }
                        >
                          <Repeat size={10} className="opacity-70" />
                          Önceki izleme · ★ {roundHalfRating(previousWatchInfo.rating).toFixed(1)}
                        </span>
                      )}
                      {isMovie && previousWatchInfo && isRewatchContext && (
                        <div className="mt-2 w-full max-w-xs rounded-xl border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface,var(--bg-surface))] px-3 py-2 text-left">
                          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-ink-500">Önceki İzleme Özeti</div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-ink-200">
                            <span className="text-amber-300">★ {roundHalfRating(previousWatchInfo.rating).toFixed(1)}</span>
                            {previousWatchInfo.watchedAt && (
                              <span className="text-ink-400">{formatDateTime(previousWatchInfo.watchedAt)}</span>
                            )}
                            {previousWatchInfo.fromArchive && (
                              <span className="text-[10px] font-semibold text-ink-500">Arşiv kaydı</span>
                            )}
                          </div>
                          {previousWatchInfo.note && (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-ink-300 line-clamp-3">{previousWatchInfo.note}</p>
                          )}
                          {previousWatchInfo.reviewTags && previousWatchInfo.reviewTags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {previousWatchInfo.reviewTags.slice(0, 4).map((tag) => (
                                <span key={tag} className="rounded-md border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-[9px] font-bold text-ink-300">{tag}</span>
                              ))}
                            </div>
                          )}
                          {previousWatchInfo.fromArchive && !previousWatchInfo.note && !previousWatchInfo.reviewTags?.length && (
                            <p className="mt-1 text-[10px] italic text-ink-500">Arşivde ayrıntı yok</p>
                          )}
                        </div>
                      )}
                      {isMovie && duelRating !== null && displayRating !== null && Math.abs(duelRating - roundHalfRating(displayRating)) >= 0.5 && (
                        <span className="text-[10px] text-amber-300 mt-0.5 font-bold">Düello: {duelRating.toFixed(1)}</span>
                      )}
                    </div>
                  )}

                  {isMovie && liveMovie && (
                    <div className="flex items-center gap-2 flex-wrap justify-center mt-2">
                      {rewatchTimerInfo && (
                        <div className="flex items-center gap-1.5 bg-sky-500/15 border border-sky-500/40 text-sky-300 px-3 py-2 rounded-xl text-xs font-bold">
                          <Timer size={14} className={rewatchTimerInfo.isPaused ? 'text-amber-400' : 'animate-pulse text-sky-400'} />
                          <span className="tabular-nums">{rewatchTimerInfo.formattedRemaining}</span>
                          <button
                            type="button"
                            onClick={() => togglePauseRewatchingMovie(liveMovie.id)}
                            title={rewatchTimerInfo.isPaused ? 'Devam Et' : 'Duraklat'}
                            className="ml-1 text-amber-300 hover:text-white"
                          >
                            {rewatchTimerInfo.isPaused ? <Play size={13} className="fill-current" /> : <Pause size={13} />}
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelRewatchingMovie(liveMovie.id)}
                            title="Sayacı İptal Et"
                            className="ml-0.5 text-ink-400 hover:text-red-400"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                      {isRewatchFlow && !rewatchTimerInfo && (
                        <button
                          type="button"
                          onClick={() => startRewatchingMovie(liveMovie.id, isPastForRewatch)}
                          disabled={anotherTimerActive}
                          title={anotherTimerActive ? 'Başka bir filmin sayacı açık!' : 'İsterseniz tekrar izleme sayacını başlatın'}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                            anotherTimerActive
                              ? 'bg-ink-900 text-ink-500 border-ink-800 cursor-not-allowed'
                              : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/30'
                          }`}
                        >
                          {anotherTimerActive ? <Lock size={13} /> : <Play size={13} className="fill-current" />} Sayaç Başlat (Opsiyonel)
                        </button>
                      )}
                      {!liveMovie.watched && !liveHistoryItem && (
                        isPlanned ? (
                          // YENİ: HAFTALIK PLANA EKLENMİŞ FİLM İÇİN KİLİTLİ BUTON
                          <div 
                            title="Bu film haftalık planda. Puanlamak veya izlemek için Planlayıcı sekmesine gidin."
                            className="flex items-center justify-center gap-1 text-[11px] px-3.5 py-2 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-400 font-bold w-full md:w-auto whitespace-nowrap cursor-not-allowed"
                          >
                            <Lock size={12} /> Takvime Planlandı
                          </div>
                        ) : timerInfo ? (
                          <div className="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-3 py-2 rounded-xl text-xs font-bold">
                            <Timer size={14} className={timerInfo.isPaused ? 'text-amber-400' : 'animate-pulse text-emerald-400'} />
                            <span className="tabular-nums">{timerInfo.formattedRemaining}</span>
                            <button
                              type="button"
                              onClick={() => togglePauseWatchingMovie(liveMovie.id)}
                              title={timerInfo.isPaused ? 'Devam Et' : 'Duraklat'}
                              className="ml-1 text-amber-300 hover:text-white"
                            >
                              {timerInfo.isPaused ? <Play size={13} className="fill-current" /> : <Pause size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => cancelWatchingMovie(liveMovie.id)}
                              title="Sayacı İptal Et"
                              className="ml-0.5 text-ink-400 hover:text-red-400"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startWatchingMovie(liveMovie.id, false)}
                            title={anotherTimerActive ? 'Başka bir filmin sayacı açık!' : 'Geri Sayımı Başlat'}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                              anotherTimerActive
                                ? 'bg-ink-900 text-ink-500 border-ink-800 cursor-not-allowed'
                                : 'bg-ink-800 hover:bg-emerald-900/30 text-emerald-400 border-emerald-500/30'
                            }`}
                          >
                            {anotherTimerActive ? <Lock size={13} /> : <Play size={13} className="fill-current" />} Başlat
                          </button>
                        )
                      )}

                      {!isPlanned && (
                        <button
                          type="button"
                          onClick={handleOpenMovieRating}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-md ${
                            liveMovie.watched || liveHistoryItem
                              ? 'bg-ink-800 hover:bg-ink-700 text-gold-400 border border-gold-500/30 hover:scale-105'
                              : timerInfo && !timerInfo.canRateWithTimer
                              ? 'bg-ink-800 text-ink-500 border border-ink-700 cursor-not-allowed'
                              : 'bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-400 hover:to-gold-500 text-ink-950 font-black shadow-gold-500/20 hover:scale-105'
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
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all shadow-md ${
                            !isPastForRewatch && rewatchCooldown && !rewatchCooldown.canRewatch
                              ? 'bg-ink-800 text-ink-500 border-ink-700 cursor-not-allowed'
                              : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/30 hover:scale-105'
                          }`}
                        >
                          <Repeat size={13} /> Tekrar İzle
                        </button>
                      )}
                      {liveMovie.watched && !rewatchTimerInfo && !isRewatchFlow && !isPastForRewatch && rewatchCooldown && !rewatchCooldown.canRewatch && rewatchCooldown.lastWatchedAt && (
                        <p className="mt-1.5 text-[10px] font-semibold text-ink-400">
                          Son izleme {formatDateTime(rewatchCooldown.lastWatchedAt)}
                          {rewatchCooldown.fromArchive ? ' (arşiv)' : ''} · {formatRewatchRemaining(rewatchCooldown.remainingMs)} kaldı
                        </p>
                      )}
                    </div>
                  )}

                  {isMovie && liveMovie && firstWatch && movieHistory.length > 1 && (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-ink-300 bg-[color:var(--surface,var(--bg-surface))] border border-[color:var(--line-2,var(--border-dim))] px-2.5 py-1.5 rounded-xl">
                      <History size={11} className="text-violet-300" />
                      <span>İlk izleme: {formatDateShort(firstWatch.watchedAt)}</span>
                      {firstWatch.rating != null && (
                        <span className="text-ink-400">· {roundHalfRating(firstWatch.rating).toFixed(1)}/10</span>
                      )}
                      {firstWatch.note && <span className="text-ink-500 truncate max-w-[220px]">· {firstWatch.note}</span>}
                    </div>
                  )}

                  {!isMovie && liveHistoryItem && (
                    <button
                      type="button"
                      onClick={handleOpenHistoryItemRating}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-ink-800 hover:bg-ink-700 text-azure-400 border border-azure-500/30 transition-all shadow-md hover:scale-105 mt-2"
                    >
                      <Edit2 size={13} /> Bölüm Puanını Düzenle
                    </button>
                  )}

                  {!isMovie && liveSeries && nextEpisodeToWatch && (
                    <button
                      type="button"
                      onClick={() => handleOpenEpisodeRating(nextEpisodeToWatch, false)}
                      className="flex items-center gap-1.5 bg-gradient-to-r from-azure-500 to-azure-600 hover:from-azure-400 hover:to-azure-500 text-white px-3.5 py-2 rounded-xl text-xs font-black transition-all shadow-lg shadow-azure-500/20 hover:scale-105 mt-2"
                    >
                      <Star size={14} className="fill-current" />
                      Sıradaki: S{nextEpisodeToWatch.season} B{nextEpisodeToWatch.episode} Puanla
                    </button>
                  )}

                  {!isMovie && liveSeries && !nextEpisodeToWatch && liveSeries.episodes.length > 0 && (
                    <div className="flex items-center gap-1 text-xs font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-1.5 rounded-xl mt-2">
                      <CheckCircle2 size={14} /> Tüm Bölümler Puanlandı
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 sm:gap-3 mt-3 text-xs text-ink-300 font-medium">
                {year && (
                  <span className="flex items-center gap-1.5 bg-ink-800/70 px-2.5 py-1 rounded-lg border border-ink-700/50">
                    <Calendar size={13} className="text-gold-400" /> {year}
                  </span>
                )}
                {runtime && (
                  <span className="flex items-center gap-1.5 bg-ink-800/70 px-2.5 py-1 rounded-lg border border-ink-700/50">
                    <Clock size={13} className="text-gold-400" /> {runtime} dk
                  </span>
                )}
                {isMovie && !isPastWatchMovie && actualRuntime && runtime && actualRuntime < runtime && (
                  <span className="flex items-center gap-1.5 bg-emerald-500/15 text-emerald-300 px-2.5 py-1 rounded-lg border border-emerald-500/30 font-bold">
                    <Zap size={13} className="text-emerald-400" /> {actualRuntime} dk'da bitti ({runtime - actualRuntime} dk kâr)
                  </span>
                )}
                {!isMovie && liveSeries && (
                  <span className="flex items-center gap-1.5 bg-ink-800/70 px-2.5 py-1 rounded-lg border border-ink-700/50">
                    <Tv size={13} className="text-azure-400" /> {watchedEpisodes.length} / {liveSeries.episodes.length} Bölüm
                  </span>
                )}
                {watchedAt && !isPastWatchMovie && (
                  <span className="flex items-center gap-1.5 bg-emerald-500/10 text-emerald-300 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                    <Sparkles size={13} /> {liveHistoryItem ? formatDateTime(watchedAt) : formatDateShort(watchedAt)}
                  </span>
                )}
              </div>

              {genres && genres.length > 0 && (
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 mt-2.5">
                  {genres.map((g) => (
                    <span key={g} className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gold-500/10 text-gold-300 border border-gold-500/20">{g}</span>
                  ))}
                </div>
              )}

              {reviewTags && reviewTags.length > 0 && (
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 mt-2.5">
                  {reviewTags.map((tag) => (
                    <span key={tag} className="text-[11px] sm:text-xs font-black px-2.5 py-1 rounded-xl bg-gold-500/20 text-gold-300 border border-gold-500/40 shadow-sm">{tag}</span>
                  ))}
                </div>
              )}

              <div className="mt-4 bg-ink-950/60 border border-ink-800/80 rounded-2xl p-3.5 sm:p-4 text-left shadow-inner">
                <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 mb-1.5">Konu & Özet</div>
                {overview ? (
                  <p className="text-xs sm:text-sm text-ink-200 leading-relaxed">{overview}</p>
                ) : (
                  <p className="text-xs text-ink-500 italic">
                    Bu yapım için henüz bir özet bilgisi bulunmuyor. Filmler/Diziler sayfasındaki "Eksikleri Tamamla" butonunu kullanarak TMDB verilerini çekebilirsin.
                  </p>
                )}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2">
                {watchLinks.map((link, idx) => {
                  const Icon = link.icon;
                  if (link.isTrailer) {
                    return (
                      <a key={idx} href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-bold transition-all shadow-lg shadow-red-600/20">
                        <Icon size={14} /> {link.text}
                      </a>
                    );
                  }
                  return (
                    <a
                      key={idx}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 bg-ink-800 hover:bg-ink-700 text-gold-400 border border-gold-500/30 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold transition-all"
                    >
                      {link.logo ? <img loading="lazy" decoding="async" src={link.logo} alt={link.text} className="w-3.5 h-3.5 rounded-sm object-cover"  onError={handleImgFallback}/> : <Icon size={13} />}
                      {link.text}
                    </a>
                  );
                })}
              </div>

              {quickActions.length > 0 && (
                <div className="mt-3.5">
                  <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 mb-1.5 text-center md:text-left">
                    Hızlı Aksiyonlar
                  </div>
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2">
                    {quickActions.map(({ tpl, href }) => {
                      const Icon = QUICK_ACTION_ICONS[tpl.icon] || ExternalLink;
                      if (!href) {
                        // Eksik alan (örn. tmdbId) → disabled + tooltip
                        return (
                          <span
                            key={tpl.id}
                            title="Eksik bilgi (örn. tmdbId)"
                            aria-disabled="true"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-semibold border opacity-50 cursor-not-allowed select-none"
                            style={{ background: 'var(--bg-surface, #12121a)', borderColor: 'var(--line, var(--border-dim))', color: 'var(--muted, #9a9a96)' }}
                          >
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
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-xs font-bold transition-all border"
                          style={primary
                            ? { background: 'var(--blob-1, rgba(232, 56, 79, .14))', borderColor: 'var(--red, var(--color-1, #e8384f))', color: 'var(--text-main, #f4f4f2)' }
                            : { background: 'var(--bg-surface, #12121a)', borderColor: 'var(--line, var(--border-dim))', color: 'var(--muted, #9a9a96)' }}
                        >
                          <Icon size={13} style={primary ? { color: 'var(--red, var(--color-1, #e8384f))' } : undefined} />
                          {normalizeActionLabel(tpl.label)}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {(displayNote || (detailedRating && Object.keys(detailedRating).length > 0)) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 pt-2 border-t border-ink-800/60">
              {displayNote && (
                <div
                  onClick={() => setIsMainNoteExpanded(!isMainNoteExpanded)}
                  title={isMainNoteExpanded ? 'Küçültmek için tıkla' : 'Tamamını okumak için tıkla'}
                  className="bg-ink-950/70 hover:bg-ink-950 border border-gold-500/30 rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between cursor-pointer transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-widest text-gold-400 mb-2">
                      <span className="flex items-center gap-1.5"><StickyNote size={14} /> Kişisel İnceleme & Notun</span>
                      <span className="text-[10px] text-ink-500 font-semibold">{isMainNoteExpanded ? 'Küçült' : 'Büyüt'}</span>
                    </div>
                    <p className={`text-xs sm:text-sm text-ink-100 italic leading-relaxed ${isMainNoteExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-2'}`}>"{displayNote}"</p>
                  </div>
                </div>
              )}

              {detailedRating && Object.keys(detailedRating).length > 0 && (
                <div className="bg-ink-950/70 border border-ink-800 rounded-2xl p-3.5 sm:p-4">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-azure-400 mb-3">
                    <SlidersHorizontal size={14} /> Detaylı Kriter Analizi
                  </div>
                  <div className="space-y-2">
                    {Object.entries(detailedRating).map(([critId, score]) => {
                      const critObj = appData.criteria?.find((c) => c.id === critId);
                      const critName = critObj ? critObj.name : critId;
                      const pct = Math.min(100, Math.max(0, (Number(score) / 10) * 100));
                      return (
                        <div key={critId} className="space-y-1">
                          <div className="flex justify-between text-xs font-bold">
                            <span className="text-ink-200">{critName}</span>
                            <span className="text-gold-400">{score} / 10</span>
                          </div>
                          <div className="h-2 w-full bg-ink-900 rounded-full overflow-hidden border border-ink-800">
                            <div className="h-full bg-gradient-to-r from-gold-500 to-azure-500 rounded-full transition-all duration-700" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {((directorsOrCreators && directorsOrCreators.length > 0) || (cast && cast.length > 0) || (studios && studios.length > 0) || (keywords && keywords.length > 0)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-2 border-t border-ink-800/60">
              {directorsOrCreators && directorsOrCreators.length > 0 && (
                <div className="bg-ink-950/40 border border-ink-800/60 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 flex items-center gap-1.5 mb-2">
                    <User size={13} className="text-gold-400" /> {isMovie ? 'Yönetmen' : 'Yaratıcı / Yönetmen'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {directorsOrCreators.map((d) => (
                      <span key={d} className="text-xs font-bold bg-ink-800/90 text-ink-100 px-2.5 py-1 rounded-lg border border-ink-700/60">{d}</span>
                    ))}
                  </div>
                </div>
              )}

              {studios && studios.length > 0 && (
                <div className="bg-ink-950/40 border border-ink-800/60 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 flex items-center gap-1.5 mb-2">
                    <Building2 size={13} className="text-azure-400" /> Yapımcı Stüdyo
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {studios.map((s) => (
                      <span key={s} className="text-xs font-semibold bg-ink-800/90 text-ink-200 px-2.5 py-1 rounded-lg border border-ink-700/60">{s}</span>
                    ))}
                  </div>
                </div>
              )}

              {cast && cast.length > 0 && (
                <div className="bg-ink-950/40 border border-ink-800/60 rounded-2xl p-3.5 sm:col-span-2">
                  <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 flex items-center gap-1.5 mb-2">
                    <Users size={13} className="text-gold-400" /> Başrol Oyuncuları
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cast.map((actor) => (
                      <span key={actor} className="text-xs font-medium bg-ink-800/80 text-ink-100 px-2.5 py-1 rounded-xl border border-ink-700/50">{actor}</span>
                    ))}
                  </div>
                </div>
              )}

              {keywords && keywords.length > 0 && (
                <div className="bg-ink-950/40 border border-ink-800/60 rounded-2xl p-3.5 sm:col-span-2">
                  <div className="text-[10px] font-black uppercase tracking-widest text-ink-400 flex items-center gap-1.5 mb-2">
                    <Tag size={13} className="text-emerald-400" /> Temalar & Etiketler (DNA)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {keywords.slice(0, 15).map((kw) => (
                      <span key={kw} className="text-[11px] bg-ink-900 text-ink-400 px-2 py-0.5 rounded-md border border-ink-800">#{kw}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!isMovie && watchedEpisodes.length > 0 && (
            <div className="pt-2 border-t border-ink-800/60">
              <div className="text-xs font-black uppercase tracking-widest text-azure-400 mb-3 flex items-center gap-2">
                <Tv size={14} /> İzlenen Bölümler & Notların ({watchedEpisodes.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                {watchedEpisodes.map((ep) => {
                  const isEpExpanded = expandedEpNotes.has(ep.id);
                  return (
                    <div key={ep.id} className="bg-ink-950/60 border border-ink-800/80 rounded-xl p-3 flex flex-col justify-between gap-2 hover:border-azure-500/40 transition-colors">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-ink-100">{ep.season}. Sezon {ep.episode}. Bölüm</span>
                        <div className="flex items-center gap-1.5">
                          {ep.rating !== null && (
                            <span className={`text-[11px] px-2 py-0.5 rounded-md font-bold ${ratingBgClass(ep.rating)}`}>{ep.rating}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEpisodeRating(ep, true)}
                            className="p-1 text-ink-500 hover:text-azure-400 bg-ink-900 rounded-md transition-colors"
                            title="Bu Bölümün Puanını / Notunu Düzenle"
                          >
                            <Edit2 size={12} />
                          </button>
                        </div>
                      </div>

                      {ep.reviewTags && ep.reviewTags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {ep.reviewTags.map((t) => (
                            <span key={t} className="text-[10px] font-bold bg-azure-500/15 text-azure-300 border border-azure-500/30 px-2 py-0.5 rounded-md">{t}</span>
                          ))}
                        </div>
                      )}

                      {ep.note && (
                        <p
                          onClick={() => toggleEpNote(ep.id)}
                          title={isEpExpanded ? 'Küçültmek için tıkla' : 'Tamamını okumak için tıkla'}
                          className={`text-xs text-ink-300 italic bg-ink-900/60 hover:bg-ink-900 p-2 rounded-lg border-l-2 border-azure-500/40 cursor-pointer ${
                            isEpExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-1'
                          }`}
                        >
                          "{ep.note}"
                        </p>
                      )}
                      {ep.watchedAt && <div className="text-[10px] text-ink-500 text-right">{formatDateShort(ep.watchedAt)}</div>}
                    </div>
                  );
                })}
              </div>
            </div>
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