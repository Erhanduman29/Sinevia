import { useState, useMemo, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Film,
  Tv,
  StickyNote,
  Clock,
  Search,
  ArrowRight,
  Star as StarIcon,
  Edit2,
  Calendar,
  Eye,
  Sparkles,
  LayoutList,
  LayoutGrid,
  Flame,
  SlidersHorizontal,
  Quote,
  Award,
  Tag,
  History,
  Skull,
  X,
  Repeat,
  Swords,
} from 'lucide-react';
import { useActions, useLibrary, useSettings } from '../context/slices';
import { ratingBgClass, formatDateTime, formatDateShort, localDayKey } from '../lib/utils';
import { getRewatchCooldown, formatRewatchRemaining, resolvePreviousWatch } from '../lib/rewatch';
import type { PreviousWatchInfo } from '../lib/rewatch';
import { roundHalfRating } from '../lib/rating';
import { MAX_FILTER_PRESETS, loadFilterPresets, saveFilterPreset, deleteFilterPreset, type FilterPreset } from '../lib/filterPresets';
import RatingModal from '../components/RatingModal';
import MediaDetailModal from '../components/MediaDetailModal';
import PaginationBar from '../components/PaginationBar';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import TabBar from '../components/TabBar';
import type { DetailModalTarget } from '../components/MediaDetailModal';
import type { WatchHistoryItem, Movie, Series, RevivedAutopsy } from '../types';
import type { ArchivedStats } from '../types/appState';
import { handleImgFallback } from '../lib/selectors';
import { useFilteredHistory } from '../lib/selectorHooks';
import { usePagination } from '../hooks/usePagination';
import { useTutorial } from '../context/TutorialContext';

type SortMode = 'newest' | 'oldest' | 'rating';
type FilterType = 'all' | 'movie' | 'series';
type ViewMode = 'timeline' | 'grid' | 'past';
interface HistoryFilterPreset {
  search: string;
  sortMode: SortMode;
  filterType: FilterType;
  onlyWithNotes: boolean;
  onlyHighRated: boolean;
  onlyRewatches: boolean;
  selectedTagFilter: string | null;
  viewMode: ViewMode;
}

/* Premium tokenlar yalnızca premium-dark temasında tanımlı; plain-dark gibi
   diğer temalarda fallback taban değişkenlere düşer (var(--r, 16px), var(--red, var(--color-1, #e8384f)), var(--glass, var(--bg-card))). */

/* Premium tokenlar yalnızca premium-dark temasında tanımlı; plain-dark gibi
   diğer temalarda fallback taban değişkenlere düşer (var(--x, var(--y))). */
const monoLabel = 'text-[10px] font-bold uppercase tracking-[0.22em] text-[color:var(--red-hi,var(--color-1))]';

const accent = 'var(--red, var(--color-1, #e8384f))';

export default function HistoryPage() {
  const { history, movies, series, archivedStats } = useLibrary();
  const { criteria } = useSettings();
  const { updateHistoryRating } = useActions();
  const { notifyEvent } = useTutorial();
  const [expandedSeries, setExpandedSeries] = useState<Set<string>>(new Set());
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  const [editingItem, setEditingItem] = useState<WatchHistoryItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<DetailModalTarget | null>(null);
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [onlyWithNotes, setOnlyWithNotes] = useState(false);
  const [onlyHighRated, setOnlyHighRated] = useState(false);
  const [onlyRewatches, setOnlyRewatches] = useState(false);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [filterPresets, setFilterPresets] = useState<FilterPreset<HistoryFilterPreset>[]>(() => loadFilterPresets<HistoryFilterPreset>('history'));
  const [presetName, setPresetName] = useState('');
  const [presetError, setPresetError] = useState('');

  const saveCurrentHistoryPreset = () => {
    const result = saveFilterPreset<HistoryFilterPreset>('history', presetName, {
      search,
      sortMode,
      filterType,
      onlyWithNotes,
      onlyHighRated,
      onlyRewatches,
      selectedTagFilter,
      viewMode,
    });
    if (result.ok) {
      setFilterPresets(result.presets);
      setPresetName('');
      setPresetError('');
    } else if (result.reason === 'empty') {
      setPresetError('Ön ayar adı girin.');
    } else if (result.reason === 'limit') {
      setPresetError(`En fazla ${MAX_FILTER_PRESETS} ön ayar kaydedilebilir.`);
    } else {
      setPresetError('Ön ayar kaydedilemedi.');
    }
  };

  const applyHistoryPreset = (preset: FilterPreset<HistoryFilterPreset>) => {
    const value = preset.value;
    setSearch(value.search || '');
    setSortMode(value.sortMode || 'newest');
    setFilterType(value.filterType || 'all');
    setOnlyWithNotes(Boolean(value.onlyWithNotes));
    setOnlyHighRated(Boolean(value.onlyHighRated));
    setOnlyRewatches(Boolean(value.onlyRewatches));
    setSelectedTagFilter(value.selectedTagFilter ?? null);
    if (value.viewMode) setViewMode(value.viewMode);
  };

  const removeHistoryPreset = (id: string) => {
    setFilterPresets(deleteFilterPreset<HistoryFilterPreset>('history', id));
  };

  const isItemPastWatch = (h: WatchHistoryItem): boolean => {
    if (h.isPastWatch) return true;
    if (h.kind === 'series' || h.type === 'series') {
      const s = series.find((x) => x.id === (h.seriesId || h.itemId || h.id));
      if (s?.isPastWatch) return true;
      return false;
    }
    if (h.kind === 'movie' || h.type === 'movie') {
      const m = movies.find((x) => x.id === (h.itemId || h.id));
      if (m?.isPastWatch) return true;
    }
    return false;
  };

  const regularHistory = useMemo(
    () => history.filter((h) => !isItemPastWatch(h)),
    [history, movies, series]
  );

  const pastHistory = useMemo(
    () => history.filter((h) => isItemPastWatch(h)),
    [history, movies, series]
  );

  const activeBaseHistory = viewMode === 'past' ? pastHistory : regularHistory;

  const usedReviewTags = useMemo(() => {
    const set = new Set<string>();
    activeBaseHistory.forEach((h) => (h.reviewTags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [activeBaseHistory]);

  const activeFilterCount =
    (search.trim() !== '' ? 1 : 0) +
    (viewMode !== 'past' && filterType !== 'all' ? 1 : 0) +
    (onlyWithNotes ? 1 : 0) +
    (onlyHighRated ? 1 : 0) +
    (onlyRewatches ? 1 : 0) +
    (selectedTagFilter ? 1 : 0) +
    (sortMode !== 'newest' ? 1 : 0);

  const resetAllFilters = () => {
    setSearch('');
    setFilterType('all');
    setOnlyWithNotes(false);
    setOnlyHighRated(false);
    setOnlyRewatches(false);
    setSelectedTagFilter(null);
    setSortMode('newest');
  };

  // GLOBAL ARAMADAN GEÇMİŞ KAYDINA GİT
  useEffect(() => {
    const applySearchAction = () => {
      try {
        const action = sessionStorage.getItem('sinevia_search_action');
        if (!action || !action.startsWith('history:')) return;
        sessionStorage.removeItem('sinevia_search_action');
        const title = action.slice('history:'.length).trim();
        setViewMode('timeline');
        resetAllFilters();
        if (title) setSearch(title);
      } catch {
        /* sessionStorage kapalıysa normal açılış */
      }
    };
    applySearchAction();
    window.addEventListener('sinevia-search-action', applySearchAction);
    return () => window.removeEventListener('sinevia-search-action', applySearchAction);
  }, []);

  // İstatistik hücresine tıklanınca ilgili görünümü/filtreyi uygular.
  const applyStatFilter = (type: 'movie' | 'series') => {
    resetAllFilters();
    if (viewMode === 'past') setViewMode('timeline');
    setFilterType(type);
  };

  // Günlük Özet İstatistikleri
  const diaryStats = useMemo(() => {
    const total = regularHistory.length;
    const movies = regularHistory.filter((h) => h.kind === 'movie' || h.type === 'movie').length;
    const episodes = total - movies;
    const withNotes = regularHistory.filter((h) => h.note && h.note.trim().length > 0).length;
    const uniqueDays = new Set(
      regularHistory.map((h) => (h.watchedAt ? localDayKey(h.watchedAt) : '')).filter(Boolean)
    ).size;
    const rated = regularHistory.filter((h) => h.rating !== null);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, h) => sum + (h.rating || 0), 0) / rated.length).toFixed(1)
        : '-';

    return { total, movies, episodes, withNotes, uniqueDays, avgRating };
  }, [regularHistory]);

  const rewatchCount = useMemo(
    () => activeBaseHistory.filter((h) => h.isRewatch).length,
    [activeBaseHistory]
  );

  const filteredBaseHistory = useMemo(
    () => (onlyRewatches ? activeBaseHistory.filter((h) => h.isRewatch) : activeBaseHistory),
    [activeBaseHistory, onlyRewatches]
  );

  const processedItems = useFilteredHistory(
    filteredBaseHistory, viewMode, filterType, onlyWithNotes, onlyHighRated, selectedTagFilter, search, sortMode
  );

  const seriesGroups = new Map<string, WatchHistoryItem[]>();
  processedItems
    .filter((h) => h.kind === 'series' || h.type === 'series')
    .forEach((h) => {
      const sid = h.seriesId || h.itemId || h.id;
      const arr = seriesGroups.get(sid) || [];
      arr.push(h);
      seriesGroups.set(sid, arr);
    });

  const latestPerSeries = new Map<string, WatchHistoryItem>();
  processedItems
    .filter((h) => h.kind === 'series' || h.type === 'series')
    .forEach((h) => {
      const sid = h.seriesId || h.itemId || h.id;
      const existing = latestPerSeries.get(sid);
      if (!existing || new Date(h.watchedAt) > new Date(existing.watchedAt)) {
        latestPerSeries.set(sid, h);
      }
    });

  const displayItems: { type: 'movie' | 'series'; item: WatchHistoryItem; seriesId?: string }[] = [];
  const seenSeries = new Set<string>();

  for (const item of processedItems) {
    if (item.kind === 'movie' || item.type === 'movie') {
      displayItems.push({ type: 'movie', item });
    } else {
      const sid = item.seriesId || item.itemId || hIdFallback(item);
      if (!seenSeries.has(sid)) {
        seenSeries.add(sid);
        const latest = latestPerSeries.get(sid)!;
        displayItems.push({ type: 'series', item: latest, seriesId: sid });
      }
    }
  }

  function hIdFallback(item: WatchHistoryItem) {
    return item.seriesId || item.itemId || item.id;
  }

  // Sayfalama, dizi tekilleştirmesinden SONRA uygulanır: bir dizi birden fazla
  // sayfada tekrar etmez. Filtre/arama/sıralama değişince 1. sayfaya dönülür.
  const historyPagination = usePagination(displayItems.length, {
    resetKey: `${viewMode}|${filterType}|${search}|${sortMode}|${onlyWithNotes}|${onlyHighRated}|${onlyRewatches}|${selectedTagFilter ?? ''}`,
  });
  const pagedDisplayItems = useMemo(
    () => displayItems.slice(historyPagination.start, historyPagination.end),
    [displayItems, historyPagination.start, historyPagination.end]
  );

  const groupedByDate = new Map<
    string,
    { type: 'movie' | 'series'; item: WatchHistoryItem; seriesId?: string }[]
  >();
  pagedDisplayItems.forEach((d) => {
    const dateKey = new Date(d.item.ratingChangedAt || d.item.watchedAt).toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      weekday: 'long',
    });
    const arr = groupedByDate.get(dateKey) || [];
    arr.push(d);
    groupedByDate.set(dateKey, arr);
  });

  const toggleSeries = (sid: string) => {
    setExpandedSeries((prev) => {
      const next = new Set(prev);
      if (next.has(sid)) next.delete(sid);
      else next.add(sid);
      return next;
    });
  };

  const toggleNoteExpand = (id: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openMovieDetail = (item: WatchHistoryItem, movieData?: Movie, rewatch = false) => {
    const fallbackMovie: Movie = movieData || {
      id: item.itemId || item.id,
      title: item.title,
      year: item.year || '',
      genres: item.genres || [],
      collectionId: null,
      watched: true,
      isPastWatch: item.isPastWatch,
      rating: item.rating,
      detailedRating: item.detailedRating,
      reviewTags: item.reviewTags,
      note: item.note,
      watchedAt: item.watchedAt,
      addedAt: item.watchedAt,
    };
    setDetailTarget({ type: 'movie', data: fallbackMovie, historyItem: item, ...(rewatch ? { rewatch: true } : {}) });
  };

  const openSeriesDetail = (item: WatchHistoryItem, seriesData?: Series) => {
    const fallbackSeries: Series = seriesData || {
      id: item.seriesId || item.itemId || item.id,
      title: item.title,
      year: item.year,
      genres: item.genres || [],
      episodes: [],
      addedAt: item.watchedAt,
    };
    setDetailTarget({ type: 'series', data: fallbackSeries, historyItem: item });
  };

  return (
    <div className="sv-page animate-fade-in">
      <PageHeader
        icon={<Clock size={20} />}
        title="Geçmiş"
        subtitle="İzlediğin tüm yapımların kronolojik zaman tüneli ve inceleme arşivin"
        tone="red"
        actions={
          history.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="sv-label">Arşiv</span>
              <span className="sv-badge tabular-nums">{String(history.length).padStart(3, '0')}</span>
            </div>
          ) : undefined
        }
      />

      {/* 2. SİNEMA GÜNLÜĞÜ ÖZET — MONO SAYAÇ BANDI */}
      {history.length > 0 && (
        <div
          data-tutorial="history-stats"
          className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2 rounded-2xl border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--glass, var(--bg-card))] shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))]"
        >
          <StatCell
            tone="red"
            icon={<Sparkles size={15} className="text-[color:var(--red-hi,var(--color-1))]" />}
            value={diaryStats.total}
            label="Toplam Kayıt"
            accent
            onClick={() => {
              resetAllFilters();
              setViewMode('timeline');
            }}
            active={viewMode === 'timeline' && activeFilterCount === 0}
          />
          <StatCell
            tone="amber"
            icon={<Film size={15} className="text-amber-400" />}
            value={diaryStats.movies}
            label="İzlenen Film"
            onClick={() => applyStatFilter('movie')}
            active={viewMode === 'timeline' && filterType === 'movie'}
          />
          <StatCell
            tone="azure"
            icon={<Tv size={15} className="text-azure-400" />}
            value={diaryStats.episodes}
            label="Dizi Bölümü"
            onClick={() => applyStatFilter('series')}
            active={viewMode === 'timeline' && filterType === 'series'}
          />
          <StatCell
            tone="emerald"
            icon={<StickyNote size={15} className="text-emerald-400" />}
            value={diaryStats.withNotes}
            label="İnceleme"
            onClick={() => setOnlyWithNotes((v) => !v)}
            active={onlyWithNotes}
          />
          <StatCell
            tone="violet"
            icon={<Calendar size={15} className="text-violet-400" />}
            value={diaryStats.uniqueDays}
            label="Aktif Gün & Ort."
            suffix={<span className="text-[color:var(--red-hi,var(--color-1))]">★{diaryStats.avgRating}</span>}
            className="col-span-2 sm:col-span-1"
          />
        </div>
      )}

      {/* 3. GÖRÜNÜM SEÇİCİ SEKMELER & ARAMA/FİLTRE BUTONU */}
      {history.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <TabBar
                accent="red"
                alignment="end"
                ariaLabel="Geçmiş görünümleri"
                dataTutorial="history-views"
                active={viewMode}
                onChange={(id) => setViewMode(id as ViewMode)}
                items={[
                  { id: 'timeline', label: 'Zaman Tüneli', icon: <LayoutList size={15} />, tutorial: 'history-view-timeline' },
                  { id: 'grid', label: 'Poster Vitrini', icon: <LayoutGrid size={15} />, tutorial: 'history-view-grid' },
                  { id: 'past', label: `Önceden (${pastHistory.length})`, icon: <History size={15} />, tutorial: 'history-view-past' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-expanded={isFilterPanelOpen}
                onClick={() => setIsFilterPanelOpen((prev) => !prev)}
                className={`sv-btn sv-btn-secondary flex-1 sm:flex-none ${
                  isFilterPanelOpen || activeFilterCount > 0
                    ? '!text-red-300 !border-red-500/40'
                    : ''
                }`}
              >
                <SlidersHorizontal size={14} className="text-[color:var(--red-hi,var(--color-1))]" />
                <span>Ara &amp; Filtrele</span>
                {activeFilterCount > 0 && (
                  <span className="sv-tab-badge">{activeFilterCount}</span>
                )}
                {isFilterPanelOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  title="Filtreleri sıfırla"
                  aria-label="Filtreleri sıfırla"
                  className="sv-btn sv-btn-danger sv-btn-icon"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* AÇILIR/KAPANIR ARAMA VE FİLTRE MERKEZİ */}
          {isFilterPanelOpen && (
            <div className="bg-[color:var(--glass, var(--bg-card))] backdrop-blur-md border border-[color:var(--line-2,var(--border-dim))] rounded-2xl p-3 sm:p-4 space-y-3 shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))] animate-fade-in">
              <div className="relative group">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[color:var(--muted,#9a9a96)] group-focus-within:text-[color:var(--red,var(--color-1,#e8384f))] transition-colors" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Yapım adı, başlık, tür veya inceleme notu ara..."
                  className="sv-input w-full h-11 pl-9 pr-8"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[color:var(--muted,#9a9a96)] hover:text-[color:var(--red,var(--color-1,#e8384f))] p-1 min-h-9 min-w-9 sm:min-h-0 sm:min-w-0 flex items-center justify-center"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {viewMode !== 'past' && (
                    <div className="flex bg-[color:var(--surface,var(--bg-surface))] rounded-xl p-1 border border-[color:var(--line-2,var(--border-dim))]">
                      <FilterChip active={filterType === 'all'} onClick={() => setFilterType('all')}>
                        Tümü
                      </FilterChip>
                      <FilterChip
                        active={filterType === 'movie'}
                        onClick={() => setFilterType('movie')}
                        icon={<Film size={12} />}
                      >
                        Filmler
                      </FilterChip>
                      <FilterChip
                        active={filterType === 'series'}
                        onClick={() => setFilterType('series')}
                        icon={<Tv size={12} />}
                      >
                        Diziler
                      </FilterChip>
                    </div>
                  )}

                  <ToggleChip active={onlyWithNotes} onClick={() => setOnlyWithNotes(!onlyWithNotes)} icon={<StickyNote size={12} />}>
                    Notlular
                  </ToggleChip>

                  <ToggleChip active={onlyHighRated} onClick={() => setOnlyHighRated(!onlyHighRated)} icon={<Flame size={12} />}>
                    8.5+
                  </ToggleChip>

                  {rewatchCount > 0 && (
                    <ToggleChip active={onlyRewatches} onClick={() => setOnlyRewatches(!onlyRewatches)} icon={<Repeat size={12} />}>
                      Tekrar izlemeler · {rewatchCount}
                    </ToggleChip>
                  )}
                </div>

                <div className="flex bg-[color:var(--surface,var(--bg-surface))] rounded-xl p-1 border border-[color:var(--line-2,var(--border-dim))]">
                  <SortChip active={sortMode === 'newest'} onClick={() => setSortMode('newest')} icon={<Clock size={11} />}>
                    En Yeni
                  </SortChip>
                  <SortChip active={sortMode === 'oldest'} onClick={() => setSortMode('oldest')}>
                    En Eski
                  </SortChip>
                  <SortChip active={sortMode === 'rating'} onClick={() => setSortMode('rating')} icon={<StarIcon size={11} />}>
                    Puan
                  </SortChip>
                </div>
              </div>

              <div className="pt-2 border-t border-[color:var(--line,var(--border-dim))] space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-ink-500">Filtre ön ayarları</span>
                  {filterPresets.map((preset) => (
                    <span key={preset.id} className="inline-flex items-center gap-1 rounded-lg border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface,var(--bg-surface))] pl-2 pr-1 py-1">
                      <button
                        type="button"
                        onClick={() => applyHistoryPreset(preset)}
                        className="text-[11px] font-bold text-ink-200 hover:text-white"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeHistoryPreset(preset.id)}
                        aria-label={`${preset.name} ön ayarını sil`}
                        className="rounded p-0.5 text-ink-500 hover:text-red-400"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => { setPresetName(e.target.value); setPresetError(''); }}
                    placeholder="Ön ayar adı..."
                    maxLength={30}
                    className="sv-input !w-auto flex-1 min-w-[140px] h-9 text-[11px] px-2.5"
                  />
                  <button
                    type="button"
                    onClick={saveCurrentHistoryPreset}
                    disabled={filterPresets.length >= MAX_FILTER_PRESETS && !filterPresets.some((p) => p.name.toLocaleLowerCase('tr-TR') === presetName.trim().toLocaleLowerCase('tr-TR'))}
                    className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg border border-[color:var(--red,var(--color-1))] bg-[color:var(--red,var(--color-1))] text-white disabled:opacity-40"
                  >
                    Kaydet ({filterPresets.length}/{MAX_FILTER_PRESETS})
                  </button>
                </div>
                {presetError && <p className="text-[10px] text-red-400">{presetError}</p>}
              </div>

              {usedReviewTags.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pt-2 border-t border-[color:var(--line,var(--border-dim))]">
                  <span className={`${monoLabel} text-ink-400 flex items-center gap-1 mr-1 flex-shrink-0`}>
                    <Tag size={11} className="text-[color:var(--red-hi,var(--color-1))]" /> Başlıklar:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter(null)}
                    className={`flex-shrink-0 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 min-h-9 sm:min-h-0 rounded-lg border transition-all ${
                      selectedTagFilter === null
                        ? 'bg-[color:var(--red, var(--color-1, #e8384f))] text-white border-[color:var(--red, var(--color-1, #e8384f))]'
                        : 'bg-[color:var(--surface,var(--bg-surface))] text-ink-400 border-[color:var(--line-2,var(--border-dim))] hover:text-ink-200'
                    }`}
                  >
                    Tümü
                  </button>
                  {usedReviewTags.map((tag) => {
                    const active = selectedTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTagFilter(active ? null : tag)}
                        className={`flex-shrink-0 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 min-h-9 sm:min-h-0 rounded-lg border transition-all ${
                          active
                            ? 'bg-[color:var(--red, var(--color-1, #e8384f))] text-white border-[color:var(--red, var(--color-1, #e8384f))] shadow-[0_0_16px_-4px_var(--red, var(--color-1, #e8384f))]'
                            : 'bg-[color:var(--surface,var(--bg-surface))] text-ink-300 border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/40'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. İÇERİK ALANI */}
      <div id="history-list" className="scroll-mt-24">
      {displayItems.length === 0 ? (
        <EmptyState
          className="!mt-0"
          icon={
            <div className="w-14 h-14 rounded-2xl bg-[color:var(--surface2,var(--bg-card))] border border-[color:var(--line-2,var(--border-dim))] flex items-center justify-center">
              {viewMode === 'past' ? (
                <History size={28} className="text-violet-400/70" />
              ) : (
                <Film size={28} className="text-ink-600" />
              )}
            </div>
          }
          title={
            viewMode === 'past'
              ? pastHistory.length === 0
                ? 'Daha önce izlediklerim kısmında henüz film yok.'
                : 'Aramaya ve filtrelere uygun kayıt bulunamadı.'
              : regularHistory.length === 0
              ? 'Henüz izlenen bir şey yok.'
              : 'Aramaya ve filtrelere uygun kayıt bulunamadı.'
          }
          description={
            viewMode === 'past'
              ? 'Bir filmi puanlarken "Önceden İzlendi" seçeneğini işaretlediğinde burada listelenir.'
              : regularHistory.length === 0
              ? 'Film veya dizi puanladıkça sinema günlüğün burada oluşacak.'
              : 'Filtreleri sıfırlamayı veya arama kelimesini değiştirmeyi dene.'
          }
        />
      ) : viewMode === 'past' ? (
        <div className="space-y-3 sm:space-y-4 animate-fade-in">
          {pagedDisplayItems.map(({ item }) => {
            const isSeries = item.kind === 'series' || item.type === 'series';
            const movieData = isSeries
              ? undefined
              : movies.find((m) => m.id === (item.itemId || item.id));
            const seriesData = isSeries
              ? series.find((s) => s.id === (item.seriesId || item.itemId || item.id))
              : undefined;
            return (
              <MovieHistoryCard
                key={item.id}
                item={item}
                movieData={movieData}
                seriesData={seriesData}
                criteriaList={criteria || []}
                isNoteExpanded={expandedNotes.has(item.id)}
                onToggleNote={() => toggleNoteExpand(item.id)}
                onEdit={() => setEditingItem(item)}
                onSelectDetail={() =>
                  isSeries ? openSeriesDetail(item, seriesData) : openMovieDetail(item, movieData)
                }
                rewatch={movieData ? { canRewatch: true, remainingMs: 0 } : undefined}
                onRewatch={
                  movieData
                    ? () => openMovieDetail(item, movieData, true)
                    : undefined
                }
                previousWatch={resolvePreviousWatch(item, history, movieData, archivedStats)}
                watchHistory={history
                  .filter((h) => h.kind === 'movie' && (h.itemId || h.id) === (item.itemId || item.id))
                  .sort((a, b) => a.watchedAt.localeCompare(b.watchedAt))}
              />
            );
          })}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 animate-fade-in">
          {pagedDisplayItems.map(({ type, item, seriesId }) => {
            const isMovie = type === 'movie';
            const movieData = isMovie
              ? movies.find((m) => m.id === (item.itemId || item.id))
              : undefined;
            const seriesData = !isMovie
              ? series.find((s) => s.id === (seriesId || item.seriesId || item.itemId || item.id))
              : undefined;
            const posterUrl = isMovie ? movieData?.posterUrl : seriesData?.posterUrl;
            const epsCount = !isMovie && seriesId ? (seriesGroups.get(seriesId) || []).length : 0;
            // Yarım Bırakma: item.abandoned yoksa itemId/seriesId lookup ile türetilir.
            const isDnf = Boolean(item.abandoned ?? (isMovie ? movieData?.abandoned : seriesData?.abandoned));
            const revivedAutopsy = isMovie ? movieData?.lastRevivedAutopsy : seriesData?.lastRevivedAutopsy;
            const prevWatch = isMovie ? resolvePreviousWatch(item, history, movieData, archivedStats) : null;

            return (
              <div
                key={isMovie ? item.id : seriesId}
                onClick={() =>
                  isMovie ? openMovieDetail(item, movieData) : openSeriesDetail(item, seriesData)
                }
                className="group relative flex flex-col bg-[color:var(--glass, var(--bg-card))] border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/50 hover:shadow-[var(--glow)] rounded-2xl overflow-hidden shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))] transition-all hover:-translate-y-1.5 cursor-pointer"
              >
                <div className="aspect-[2/3] w-full bg-[color:var(--surface,var(--bg-surface))] relative overflow-hidden">
                  {posterUrl ? (
                    <img loading="lazy" decoding="async"
                      src={posterUrl}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                     onError={handleImgFallback}/>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-ink-600">
                      {isMovie ? <Film size={32} /> : <Tv size={32} />}
                    </div>
                  )}

                  <div className="absolute top-2 left-2 bg-black/80 backdrop-blur-md text-white text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg border border-white/15 flex items-center gap-1">
                    {isMovie ? (
                      <><Film size={10} className="text-[color:var(--red-hi,var(--color-1))]" /> Film</>
                    ) : (
                      <><Tv size={10} className="text-azure-400" /> S{item.season} B{item.episode}</>
                    )}
                  </div>

                  {item.rating !== null && (
                    <div className="absolute top-2 right-2 flex items-center">
                      <RatingChangeChip rating={item.rating} previousRating={item.previousRating} size="sm" />
                    </div>
                  )}

                  <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1">
                    {item.note ? (
                      <span className="bg-emerald-500/90 text-ink-950 text-[9px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-1 shadow">
                        <StickyNote size={9} /> Notlu
                      </span>
                    ) : (
                      <span />
                    )}
                    {!isMovie && epsCount > 1 && (
                      <span className="bg-azure-500/90 text-white text-[9px] font-black px-1.5 py-0.5 rounded-md shadow">
                        {epsCount} Böl.
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm text-ink-100 truncate group-hover:text-[color:var(--red-hi,var(--color-1))] transition-colors">
                      {item.title}
                    </h3>
                    {item.isRewatch && prevWatch && (
                      <div className="mt-0.5 text-[9px] sm:text-[10px] font-mono text-ink-500 truncate">
                        Önceki ★ {roundHalfRating(prevWatch.rating).toFixed(1)}
                      </div>
                    )}
                    {(isDnf || revivedAutopsy) && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {isDnf && <DnfBadge />}
                        {revivedAutopsy && <RevivedDnfBadge autopsy={revivedAutopsy} />}
                      </div>
                    )}
                    {item.reviewTags && item.reviewTags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.reviewTags.slice(0, 2).map((t) => (
                          <span key={t} className="text-[9px] font-bold uppercase tracking-wider bg-[color:var(--blob-1,var(--color-1))] text-[color:var(--red-hi,var(--color-1))] border border-[color:var(--red, var(--color-1, #e8384f))]/30 px-1.5 py-0.5 rounded truncate">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    {item.note && (
                      <p className="text-[10px] sm:text-[11px] text-ink-400 italic line-clamp-1 mt-1">
                        "{item.note}"
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-ink-500 font-semibold mt-2 pt-1.5 border-t border-[color:var(--line,var(--border-dim))]">
                    <span className="tabular-nums">{formatDateShort(item.watchedAt)}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItem(item);
                      }}
                      className="text-ink-400 hover:text-[color:var(--red-hi,var(--color-1))] p-1 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded transition-colors"
                      title="Puanı / Notu Düzenle"
                    >
                      <Edit2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative pl-2.5 sm:pl-6 space-y-6 sm:space-y-8">
          <div className="absolute left-0.5 sm:left-2.5 top-3 bottom-3 w-px bg-gradient-to-b from-[color:var(--red, var(--color-1, #e8384f))] via-[color:var(--line-2,var(--border-dim))] to-transparent pointer-events-none" />

          {Array.from(groupedByDate.entries()).map(([dateLabel, items]) => (
            <div key={dateLabel} className="relative animate-fade-in-up">
              <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                <div className="absolute -left-[10px] sm:-left-[20px] w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-[color:var(--bg-base,#0a0a0d)] border-2 border-[color:var(--red, var(--color-1, #e8384f))] shadow-[0_0_10px_var(--red, var(--color-1, #e8384f))]" />
                <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-[color:var(--surface2,var(--bg-card))] border border-[color:var(--line-2,var(--border-dim))] px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg backdrop-blur-md shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))]">
                  <Calendar size={12} className="text-[color:var(--red-hi,var(--color-1))] flex-shrink-0" />
                  <span className={`${monoLabel} text-ink-100 truncate`}>{dateLabel}</span>
                  <span className="text-[10px] font-bold tabular-nums text-[color:var(--red-hi,var(--color-1))] bg-[color:var(--blob-1,var(--color-1))] px-1.5 py-0.5 rounded ml-0.5 flex-shrink-0">
                    {String(items.length).padStart(2, '0')}
                  </span>
                </div>
                <div className="flex-1 h-px bg-gradient-to-r from-[color:var(--line-2,var(--border-dim))] to-transparent" />
              </div>

              <div className="space-y-3 sm:space-y-4">
                {items.map(({ type, item, seriesId }) => {
                  if (type === 'movie') {
                    const movieData = movies.find((m) => m.id === (item.itemId || item.id));
                    return (
                      <MovieHistoryCard
                        key={item.id}
                        item={item}
                        movieData={movieData}
                        criteriaList={criteria || []}
                        isNoteExpanded={expandedNotes.has(item.id)}
                        onToggleNote={() => toggleNoteExpand(item.id)}
                        onEdit={() => setEditingItem(item)}
                        onSelectDetail={() => openMovieDetail(item, movieData)}
                        rewatch={
                          movieData
                            ? (() => {
                                const c = getRewatchCooldown(history, movieData.id, Date.now(), archivedStats);
                                return { canRewatch: c.canRewatch, remainingMs: c.remainingMs, lastWatchedAt: c.lastWatchedAt, fromArchive: c.fromArchive };
                              })()
                            : undefined
                        }
                        onRewatch={
                          movieData
                            ? () => openMovieDetail(item, movieData, true)
                            : undefined
                        }
                        previousWatch={resolvePreviousWatch(item, history, movieData, archivedStats)}
                        watchHistory={history
                          .filter((h) => h.kind === 'movie' && (h.itemId || h.id) === (item.itemId || item.id))
                          .sort((a, b) => a.watchedAt.localeCompare(b.watchedAt))}
                      />
                    );
                  } else {
                    const sid = seriesId!;
                    const seriesData = series.find((s) => s.id === sid);
                    // Yarım Bırakma: item.abandoned yoksa seriesId lookup ile türetilir.
                    const isDnf = Boolean(item.abandoned ?? seriesData?.abandoned);
                    const revivedAutopsy = seriesData?.lastRevivedAutopsy;
                    const eps = (seriesGroups.get(sid) || []).sort((a, b) => {
                      if (sortMode === 'oldest')
                        return new Date(a.watchedAt).getTime() - new Date(b.watchedAt).getTime();
                      if (sortMode === 'rating') return (b.rating ?? -1) - (a.rating ?? -1);
                      return new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime();
                    });
                    const isExpanded = expandedSeries.has(sid);

                    const ratedEps = eps.filter((e) => e.rating !== null);
                    const avgEpRating =
                      ratedEps.length > 0
                        ? Math.round(
                            (ratedEps.reduce((s, e) => s + (e.rating || 0), 0) / ratedEps.length) * 10
                          ) / 10
                        : null;

                    return (
                      <div
                        key={sid}
                        className="relative bg-[color:var(--glass, var(--bg-card))] backdrop-blur-md border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/40 rounded-2xl sm:rounded-3xl overflow-hidden shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))] transition-all group/series"
                      >
                        {seriesData?.posterUrl && (
                          <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-15">
                            <img loading="lazy" decoding="async" src={seriesData.posterUrl} alt="" className="w-full h-full object-cover blur-3xl scale-125 saturate-150"  onError={handleImgFallback}/>
                            <div className="absolute inset-0 bg-gradient-to-r from-[color:var(--bg-base,#0a0a0d)] via-[color:var(--bg-base,#0a0a0d)]/85 to-transparent" />
                          </div>
                        )}

                        <div
                          onClick={() => toggleSeries(sid)}
                          className="relative z-10 w-full flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 p-3.5 sm:p-5 hover:bg-[color:var(--surface,var(--bg-surface))] transition-colors cursor-pointer"
                        >
                          <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0 w-full">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openSeriesDetail(item, seriesData);
                              }}
                              title="Künye"
                              className="flex-shrink-0 w-14 sm:w-20 aspect-[2/3] rounded-xl sm:rounded-2xl bg-[color:var(--surface,var(--bg-surface))] border-2 border-[color:var(--line-2,var(--border-dim))] group-hover/poster:border-[color:var(--red, var(--color-1, #e8384f))]/60 flex items-center justify-center overflow-hidden shadow-xl relative group/poster cursor-pointer transition-colors"
                            >
                              {seriesData?.posterUrl ? (
                                <img loading="lazy" decoding="async" src={seriesData.posterUrl} alt={item.title} className="w-full h-full object-cover group-hover/poster:scale-110 transition-transform duration-300"  onError={handleImgFallback}/>
                              ) : (
                                <Tv size={22} className="text-ink-600" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 text-left">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[color:var(--blob-2,var(--color-2))] text-azure-300 border border-azure-500/30`}>
                                  <Tv size={10} /> Dizi
                                </span>
                                <span className="text-[11px] font-bold text-azure-300 bg-[color:var(--surface,var(--bg-surface))] border border-azure-500/30 px-2 py-0.5 rounded-lg">
                                  Son: S{item.season} B{item.episode}
                                </span>
                                {isDnf && <DnfBadge />}
                                {revivedAutopsy && <RevivedDnfBadge autopsy={revivedAutopsy} />}
                              </div>

                              <h3 className="text-base sm:text-xl font-bold text-ink-50 truncate mt-1 uppercase tracking-tight">
                                {item.title}
                              </h3>

                              <div className="flex items-center gap-2 flex-wrap text-[11px] sm:text-xs text-ink-300 mt-1 font-medium">
                                {seriesData?.year && <span className="tabular-nums">{seriesData.year}</span>}
                                {item.genres && item.genres.length > 0 && (
                                  <>
                                    <span className="text-ink-600">·</span>
                                    <span className="text-ink-400 truncate">{item.genres.slice(0, 3).join(', ')}</span>
                                  </>
                                )}
                              </div>

                              <div className="text-[11px] text-ink-400 mt-1.5 flex items-center gap-1 font-medium">
                                <Clock size={11} className="text-[color:var(--red-hi,var(--color-1))]" />
                                <span className="tabular-nums">{formatDateTime(item.watchedAt)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 pt-2.5 sm:pt-0 border-t border-[color:var(--line,var(--border-dim))] sm:border-0 flex-shrink-0">
                            <div className="flex items-center gap-1.5">
                              {item.rating !== null && (
                                <RatingChangeChip rating={item.rating} previousRating={item.previousRating} size="md" />
                              )}
                              {avgEpRating !== null && eps.length > 1 && (
                                <div className="text-[11px] font-bold bg-[color:var(--surface,var(--bg-surface))] border border-[color:var(--line-2,var(--border-dim))] text-ink-300 px-2 py-1 rounded-xl tabular-nums">
                                  Ort: <strong className="text-azure-400">{avgEpRating}</strong>
                                </div>
                              )}
                            </div>

                            <div className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-wider text-azure-300 bg-[color:var(--blob-2,var(--color-2))] hover:bg-azure-500/25 border border-azure-500/30 px-2.5 py-1 rounded-xl transition-colors">
                              <span>{eps.length} Bölüm</span>
                              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </div>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="relative z-10 border-t border-[color:var(--line,var(--border-dim))] bg-[color:var(--surface,var(--bg-surface))]/60 p-3 sm:p-4 space-y-2 animate-fade-in">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {eps.map((ep) => {
                                const isEpNoteExpanded = expandedNotes.has(ep.id);
                                return (
                                  <div
                                    key={ep.id}
                                    className="bg-[color:var(--glass, var(--bg-card))] border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/40 hover:shadow-[var(--glow)] rounded-xl p-3 flex flex-col justify-between gap-2 transition-all"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div>
                                        <button
                                          type="button"
                                          onClick={() => openSeriesDetail(ep, seriesData)}
                                          className="text-xs sm:text-sm font-black text-ink-100 hover:text-[color:var(--red-hi,var(--color-1))] transition-colors text-left flex items-center gap-1.5"
                                        >
                                          <span className="w-2 h-2 rounded-full bg-[color:var(--red, var(--color-1, #e8384f))]" />
                                          <span>{ep.season}. Sezon {ep.episode}. Bölüm</span>
                                        </button>
                                        <div className="text-[10px] text-ink-500 mt-0.5 flex items-center gap-1 tabular-nums">
                                          <Clock size={10} /> {formatDateTime(ep.watchedAt)}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 flex-shrink-0">
                                        {ep.rating !== null && (
                                          <RatingChangeChip rating={ep.rating} previousRating={ep.previousRating} size="xs" />
                                        )}
                                        <button
                                          onClick={() => setEditingItem(ep)}
                                          className="text-ink-400 hover:text-[color:var(--red-hi,var(--color-1))] bg-[color:var(--surface,var(--bg-surface))] p-1.5 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-lg border border-[color:var(--line-2,var(--border-dim))] transition-colors"
                                        >
                                          <Edit2 size={12} />
                                        </button>
                                      </div>
                                    </div>

                                    {ep.reviewTags && ep.reviewTags.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {ep.reviewTags.map((t) => (
                                          <span key={t} className="text-[10px] font-bold uppercase tracking-wider bg-[color:var(--blob-2,var(--color-2))] text-azure-300 border border-azure-500/30 px-2 py-0.5 rounded-md">
                                            {t}
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {ep.note && (
                                      <div
                                        onClick={() => toggleNoteExpand(ep.id)}
                                        className="bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] rounded-xl p-2 border-l-2 border-[color:var(--red, var(--color-1, #e8384f))] flex items-start gap-2 cursor-pointer transition-colors"
                                      >
                                        <Quote size={12} className="text-[color:var(--red-hi,var(--color-1))] flex-shrink-0 mt-0.5" />
                                        <p className={`text-xs text-ink-200 italic leading-relaxed flex-1 min-w-0 ${isEpNoteExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-1'}`}>
                                          {ep.note}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  }
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      <PaginationBar
        page={historyPagination.page}
        pageCount={historyPagination.pageCount}
        total={displayItems.length}
        pageSize={historyPagination.pageSize}
        onPageChange={historyPagination.setPage}
        onPageSizeChange={historyPagination.setPageSize}
        targetId="history-list"
        itemLabel="kayıt"
      />

      {editingItem && (
        <RatingModal
          title={editingItem.title}
          subtitle={
            editingItem.season != null
              ? `${editingItem.season}. Sezon ${editingItem.episode}. Bölüm (Puanı Düzenle)`
              : editingItem.year
              ? `Çıkış Yılı: ${editingItem.year} (Puanı Düzenle)`
              : 'Puanı Düzenle'
          }
          initialRating={editingItem.rating}
          initialNote={editingItem.note}
          initialDetailedRating={editingItem.detailedRating}
          initialReviewTags={editingItem.reviewTags}
          initialIsPastWatch={isItemPastWatch(editingItem)}
          allowPastWatch={editingItem.kind === 'movie' || editingItem.type === 'movie'}
          onRate={(rating, note, detailedRating, reviewTags, isPastWatch) => {
            updateHistoryRating(editingItem.id, rating, note, detailedRating, reviewTags, isPastWatch);
            notifyEvent('history_rating_edited');
            setEditingItem(null);
          }}
          onClose={() => setEditingItem(null)}
        />
      )}

      {detailTarget && (
        <MediaDetailModal target={detailTarget} onClose={() => setDetailTarget(null)} />
      )}
    </div>
  );
}

/* ---------- Küçük premium bileşenler ---------- */

/* İstatistik tonları — her hücre kendi renk kimliğiyle bağımsız cam kart */
const STAT_TONES = {
  red: 'bg-gradient-to-br from-red-500/[0.14] to-transparent hover:border-red-500/40',
  amber: 'bg-gradient-to-br from-amber-400/[0.14] to-transparent hover:border-amber-400/40',
  azure: 'bg-gradient-to-br from-azure-400/[0.14] to-transparent hover:border-azure-400/40',
  emerald: 'bg-gradient-to-br from-emerald-400/[0.14] to-transparent hover:border-emerald-400/40',
  violet: 'bg-gradient-to-br from-violet-400/[0.14] to-transparent hover:border-violet-400/40',
} as const;
const STAT_TILES = {
  red: 'bg-red-500/10 border-red-500/30',
  amber: 'bg-amber-400/10 border-amber-400/30',
  azure: 'bg-azure-500/10 border-azure-500/30',
  emerald: 'bg-emerald-500/10 border-emerald-500/30',
  violet: 'bg-violet-500/10 border-violet-500/30',
} as const;

function StatCell({
  icon,
  value,
  label,
  suffix,
  accent,
  className = '',
  tone = 'red',
  onClick,
  active = false,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  suffix?: React.ReactNode;
  accent?: boolean;
  className?: string;
  tone?: keyof typeof STAT_TONES;
  onClick?: () => void;
  active?: boolean;
}) {
  const baseClass = `relative overflow-hidden p-3 rounded-xl border transition-all duration-300 ${
    active
      ? 'border-[color:var(--red,var(--color-1,#e8384f))]/60 ring-1 ring-[color:var(--red,var(--color-1,#e8384f))]/25'
      : 'border-[color:var(--line-2,var(--border-dim))]'
  } ${STAT_TONES[tone]} ${
    onClick
      ? 'cursor-pointer text-left hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--red,var(--color-1,#e8384f))]/50'
      : 'hover:-translate-y-0.5'
  } ${className}`;

  const content = (
    <>
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${STAT_TILES[tone]} ${
            accent ? 'shadow-[0_0_16px_-6px_var(--red, var(--color-1, #e8384f))]' : ''
          }`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-xl sm:text-2xl font-black text-ink-50 leading-none tabular-nums">
            {value}
            {suffix && <span className="text-xs font-bold ml-1">{suffix}</span>}
          </div>
          <div className={`${monoLabel} text-ink-400 mt-1 truncate`}>{label}</div>
        </div>
      </div>
      <span className="absolute right-1 bottom-[-8px] font-black text-4xl text-[color:var(--ink,var(--text-main))] opacity-[0.05] select-none pointer-events-none">
        {value}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        title={`${label} filtresini uygula`}
        className={baseClass}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

function FilterChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2.5 py-1 min-h-11 sm:min-h-0 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
        active
          ? 'bg-[color:var(--surface2,var(--bg-card))] text-[color:var(--red-hi,var(--color-1))]'
          : 'text-ink-400 hover:text-ink-200'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function ToggleChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all ${
        active
          ? 'bg-[color:var(--blob-1,var(--color-1))] text-[color:var(--red-hi,var(--color-1))] border-[color:var(--red, var(--color-1, #e8384f))]/40'
          : 'bg-[color:var(--surface,var(--bg-surface))] text-ink-400 border-[color:var(--line-2,var(--border-dim))] hover:text-ink-200'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function SortChip({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 min-h-11 sm:min-h-0 text-xs font-bold uppercase tracking-wider rounded-lg transition-all flex items-center gap-1 ${
        active ? 'bg-[color:var(--surface2,var(--bg-card))] text-ink-50 shadow-sm' : 'text-ink-400 hover:text-ink-200'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/* SİNEMATİK OTOPSİ (DNF) ROZETİ — kırmızı tonlu, muted görünüm. */
function DnfBadge() {
  return (
    <span
      title="Yarım Bırakma: yarım bırakıldı"
      className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[color:var(--blob-1,var(--color-1))] text-[color:var(--red-hi,var(--color-1))] border border-[color:var(--red, var(--color-1, #e8384f))]/40 opacity-90`}
    >
      <Skull size={10} className="flex-shrink-0" />
      <span className="truncate">Operasyon İptal Edildi (DNF)</span>
    </span>
  );
}

/** v5.8 (D1): Geri alınan DNF kaydının korunan otopsi bilgisi. */
function RevivedDnfBadge({ autopsy }: { autopsy: RevivedAutopsy }) {
  const note = autopsy.note?.trim();
  const reasons = (autopsy.reasons || []).filter(Boolean);
  const detail = [reasons.join(', '), note].filter(Boolean).join(' — ');
  return (
    <span
      title={detail || 'Yarım bırakma geri alındı'}
      className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30`}
    >
      <History size={10} className="flex-shrink-0" />
      <span className="truncate">İptal edilen DNF</span>
    </span>
  );
}

/** Puan değişim göstergesi — ayrı eski/yeni çipler (her biri kendi puan renginde),
 *  ok çiplerin DIŞINDA; ek olarak "Puan değişti" rozeti gösterilir. */
const CHIP_SIZE = {
  xs: { pill: 'text-xs px-2 py-0.5 rounded-lg font-black tabular-nums', arrow: 10, marker: 10 },
  sm: { pill: 'text-xs px-2 py-0.5 rounded-xl font-black tabular-nums', arrow: 10, marker: 10 },
  md: { pill: 'px-3 py-1 rounded-xl text-sm sm:text-base font-black tabular-nums', arrow: 12, marker: 12 },
  lg: { pill: 'px-3 py-1 sm:px-4 sm:py-2 rounded-xl sm:rounded-2xl text-base sm:text-xl font-black tabular-nums', arrow: 14, marker: 13 },
};

function RatingChangeChip({ rating, previousRating, size = 'md' }: { rating: number; previousRating?: number; size?: keyof typeof CHIP_SIZE }) {
  const s = CHIP_SIZE[size];
  const star = size === 'md' || size === 'lg'
    ? <StarIcon size={size === 'lg' ? 15 : 13} className="fill-current" />
    : <span aria-hidden>★</span>;
  const gap = size === 'md' || size === 'lg' ? 'gap-1.5' : 'gap-1';

  // Değişim yoksa: eskisi gibi tek renkli çip
  if (previousRating == null || previousRating === rating) {
    return (
      <div className={`${s.pill} shadow-lg flex items-center gap-1 ${ratingBgClass(rating)}`}>
        {star}
        <span>{rating}</span>
      </div>
    );
  }

  // Değişim varsa: [eski kendi rengi] → [yeni kendi rengi] [Puan değişti]
  return (
    <div className={`flex items-center ${gap}`}>
      <div className={`${s.pill} shadow-lg flex items-center gap-1 ${ratingBgClass(previousRating)}`}>
        {star}
        <span>{previousRating}</span>
      </div>
      <ArrowRight size={s.arrow} className="shrink-0 opacity-70" />
      <div className={`${s.pill} shadow-lg flex items-center gap-1 ${ratingBgClass(rating)}`}>
        {star}
        <span>{rating}</span>
      </div>
      <span
        title="Puan değişti"
        className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-black/60 border border-white/15 text-white/75 text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap"
      >
        <History size={s.marker} />
        {(size === 'md' || size === 'lg') && <span className="hidden sm:inline">Puan değişti</span>}
      </span>
    </div>
  );
}

function MovieHistoryCard({
  item,
  movieData,
  seriesData,
  criteriaList,
  isNoteExpanded,
  onToggleNote,
  onEdit,
  onSelectDetail,
  onRewatch,
  rewatch,
  previousWatch,
  watchHistory,
}: {
  item: WatchHistoryItem;
  movieData?: Movie;
  seriesData?: Series;
  criteriaList: { id: string; name: string }[];
  isNoteExpanded: boolean;
  onToggleNote: () => void;
  onEdit: () => void;
  onSelectDetail: () => void;
  onRewatch?: () => void;
  rewatch?: { canRewatch: boolean; remainingMs: number; lastWatchedAt?: string | null; fromArchive?: boolean };
  previousWatch?: PreviousWatchInfo | null;
  watchHistory?: WatchHistoryItem[];
}) {
  const hasDetailed = item.detailedRating && Object.keys(item.detailedRating).length > 0;
  const hasTags = item.reviewTags && item.reviewTags.length > 0;
  // MOBİL: detaylı kriter ızgarası varsayılan kapalı → kart yüksekliği korunur.
  // Masaüstünde (sm:) grid her zaman açık kalır, buton gizlenir.
  const [showCrit, setShowCrit] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [showWatchHistory, setShowWatchHistory] = useState(false);
  const isSeries = Boolean(seriesData) || item.kind === 'series' || item.type === 'series';
  const posterUrl = movieData?.posterUrl || seriesData?.posterUrl;
  const isPast = Boolean(item.isPastWatch || item.rewatchedFromPast || movieData?.isPastWatch || seriesData?.isPastWatch);
  // Yarım Bırakma: item.abandoned yoksa itemId → film lookup ile türetilir.
  const isDnf = Boolean(item.abandoned ?? movieData?.abandoned ?? seriesData?.abandoned);
  const duelRating = !isSeries && movieData?.calibratedScore != null
    ? roundHalfRating(movieData.calibratedScore)
    : null;
  const isRewatch = Boolean(item.isRewatch);
  const revivedAutopsy = movieData?.lastRevivedAutopsy ?? seriesData?.lastRevivedAutopsy;

  return (
    <div className="relative bg-[color:var(--glass, var(--bg-card))] backdrop-blur-md border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/40 hover:shadow-[var(--glow)] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 shadow-[var(--shadow,0_1px_3px_rgba(0,0,0,0.25))] transition-all overflow-hidden group">
      {posterUrl && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-15 group-hover:opacity-25 transition-opacity">
          <img loading="lazy" decoding="async" src={posterUrl} alt="" className="w-full h-full object-cover blur-3xl scale-125 saturate-150"  onError={handleImgFallback}/>
          <div className="absolute inset-0 bg-gradient-to-r from-[color:var(--bg-base,#0a0a0d)] via-[color:var(--bg-base,#0a0a0d)]/85 to-transparent" />
        </div>
      )}

      <div className="relative z-10 flex flex-col sm:flex-row items-start gap-3 sm:gap-5">
        <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0 w-full">
          <button
            type="button"
            onClick={onSelectDetail}
            title="Künye"
            className="flex-shrink-0 w-14 sm:w-20 aspect-[2/3] rounded-xl sm:rounded-2xl bg-[color:var(--surface,var(--bg-surface))] border-2 border-[color:var(--line-2,var(--border-dim))] group-hover/poster:border-[color:var(--red, var(--color-1, #e8384f))]/60 flex items-center justify-center overflow-hidden shadow-xl relative group/poster cursor-pointer transition-colors"
          >
            {posterUrl ? (
              <img loading="lazy" decoding="async" src={posterUrl} alt={item.title} className="w-full h-full object-cover group-hover/poster:scale-110 transition-transform duration-300"  onError={handleImgFallback}/>
            ) : isSeries ? (
              <Tv size={22} className="text-ink-600" />
            ) : (
              <Film size={22} className="text-ink-600" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {isRewatch && (
                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-300 border border-sky-500/30`}>
                  <Repeat size={10} /> Tekrar İzleme
                </span>
              )}
              {isRewatch && item.watchNumber != null && (
                <span className="relative inline-flex">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowWatchHistory((v) => !v);
                    }}
                    className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[color:var(--surface,var(--bg-surface))] text-ink-300 border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red,var(--color-1))]/50 transition-colors`}
                    title="İzleme geçmişini göster"
                    aria-expanded={showWatchHistory}
                  >
                    {item.watchNumber}. izleme
                  </button>
                  {showWatchHistory && (
                    <div
                      className="absolute z-30 top-full left-0 mt-1 w-56 rounded-xl border border-[color:var(--line-2,var(--border-dim))] bg-[color:var(--surface2,var(--bg-card))] shadow-xl p-2.5 text-left"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className={`${monoLabel} text-ink-500 mb-1.5`}>İzleme geçmişi</div>
                      <div className="space-y-1">
                        {(watchHistory || []).map((h) => (
                          <div key={h.id} className="flex items-center justify-between gap-2 text-[11px] text-ink-300">
                            <span className="truncate">{formatDateShort(h.watchedAt)}</span>
                            <span className="font-mono font-bold text-ink-100 shrink-0">
                              {h.rating != null ? `★ ${roundHalfRating(h.rating).toFixed(1)}` : '—'}
                            </span>
                          </div>
                        ))}
                        {previousWatch?.fromArchive && (
                          <div className="text-[11px] text-ink-500 pt-1 border-t border-[color:var(--line-2,var(--border-dim))]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate">Arşivdeki önceki izleme{previousWatch.watchedAt ? ` · ${formatDateShort(previousWatch.watchedAt)}` : ''}</span>
                              <span className="font-mono font-bold shrink-0">★ {roundHalfRating(previousWatch.rating).toFixed(1)}</span>
                            </div>
                            {!previousWatch.note && !(previousWatch.reviewTags?.length) && (
                              <div className="mt-0.5 text-[10px] italic text-ink-600">Arşivde ayrıntı yok</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </span>
              )}
              {isPast ? (
                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-500/20 text-violet-300 border border-violet-500/30`}>
                  <History size={10} /> {item.rewatchedFromPast && !item.isPastWatch ? 'Önceden İzlenmişti' : 'Daha Önce İzlendi'}
                </span>
              ) : isSeries ? (
                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-azure-500/20 text-azure-300 border border-azure-500/30`}>
                  <Tv size={10} /> Dizi Kaydı
                </span>
              ) : (
                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[color:var(--blob-1,var(--color-1))] text-[color:var(--red-hi,var(--color-1))] border border-[color:var(--red, var(--color-1, #e8384f))]/30`}>
                  <Film size={10} /> Film Kaydı
                </span>
              )}
              {item.rating !== null && item.rating >= 9 && (
                <span className={`${monoLabel} inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30`}>
                  <Award size={10} /> Favori
                </span>
              )}
              {isDnf && <DnfBadge />}
              {revivedAutopsy && <RevivedDnfBadge autopsy={revivedAutopsy} />}
            </div>

            <button
              type="button"
              onClick={onSelectDetail}
              className="text-base sm:text-xl font-black text-ink-50 hover:text-[color:var(--red-hi,var(--color-1))] transition-colors text-left truncate block w-full mt-1 uppercase tracking-tight"
            >
              {item.title}
            </button>
            {revivedAutopsy && (revivedAutopsy.note || (revivedAutopsy.reasons && revivedAutopsy.reasons.length > 0)) && (
              <p className="mt-1 text-[10px] sm:text-[11px] text-amber-200/70 italic line-clamp-1">
                İptal edilen DNF notu: {[revivedAutopsy.reasons?.join(', '), revivedAutopsy.note].filter(Boolean).join(' — ')}
              </p>
            )}

            <div className="text-[11px] sm:text-xs text-ink-300 mt-1 flex items-center gap-1.5 flex-wrap font-medium">
              {(seriesData?.year || movieData?.year || item.year) && (
                <span className="tabular-nums">{seriesData?.year || movieData?.year || item.year}</span>
              )}
              {movieData?.runtime && (
                <>
                  <span className="text-ink-600">·</span>
                  <span className="tabular-nums">{movieData.runtime} dk</span>
                </>
              )}
              {item.genres && item.genres.length > 0 && (
                <>
                  <span className="text-ink-600">·</span>
                  <span className="text-ink-400 truncate">{item.genres.join(', ')}</span>
                </>
              )}
            </div>

            <div className="text-[11px] text-ink-400 mt-1.5 flex items-center gap-1 font-medium">
              {isPast ? (
                <>
                  <History size={11} className="text-violet-400" />
                  <span className="uppercase tracking-wider">Daha önce izlendi</span>
                </>
              ) : (
                <>
                  <Clock size={11} className="text-[color:var(--red-hi,var(--color-1))]" />
                  <span className="tabular-nums">{formatDateTime(item.watchedAt)}</span>
                </>
              )}
            </div>

            {hasTags && (
              <>
                {/* MOBİL: değerlendirme başlıkları tek satıra katlanır */}
                <button
                  type="button"
                  onClick={() => setShowTags((v) => !v)}
                  aria-expanded={showTags}
                  className="sm:hidden mt-2 w-full flex items-center justify-between gap-2 text-left bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] text-ink-300 px-2.5 py-1.5 rounded-xl border border-[color:var(--line-2,var(--border-dim))] transition-colors"
                >
                  <span className="min-w-0 text-[9.5px] font-bold uppercase tracking-wider leading-tight">
                    Değerlendirme Başlıkları
                  </span>
                  <span className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-[9px] font-mono tabular-nums text-ink-400">
                      {item.reviewTags!.length}
                    </span>
                    <ChevronDown
                      size={13}
                      className={`transition-transform ${showTags ? 'rotate-180' : ''}`}
                    />
                  </span>
                </button>
                <div className={`${showTags ? 'flex' : 'hidden'} sm:flex mt-2 flex-wrap items-center gap-1`}>
                  {item.reviewTags!.map((tag) => (
                    <span key={tag} className="text-[9px] sm:text-xs font-bold uppercase tracking-wider bg-[color:var(--blob-1,var(--color-1))] text-[color:var(--red-hi,var(--color-1))] border border-[color:var(--red, var(--color-1, #e8384f))]/30 px-1.5 sm:px-2 py-0.5 rounded-lg">
                      {tag}
                    </span>
                  ))}
                </div>
              </>
            )}

            {hasDetailed && (
              <>
                {/* MOBİL: kriter ızgarası tek satıra katlanır */}
                <button
                  type="button"
                  onClick={() => setShowCrit((v) => !v)}
                  aria-expanded={showCrit}
                  className="sm:hidden mt-2 w-full flex items-center justify-between gap-2 text-left bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] text-ink-300 px-2.5 py-1.5 rounded-xl border border-[color:var(--line-2,var(--border-dim))] transition-colors"
                >
                  <span className="min-w-0 text-[9.5px] font-bold uppercase tracking-wider leading-tight">
                    Detaylı Kriterler
                  </span>
                  <span className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-[9px] font-mono tabular-nums text-ink-400">
                      {Object.keys(item.detailedRating!).length}
                    </span>
                    <ChevronDown
                      size={13}
                      className={`transition-transform ${showCrit ? 'rotate-180' : ''}`}
                    />
                  </span>
                </button>
                <div className={`${showCrit ? 'flex' : 'hidden'} sm:flex mt-2 flex-wrap items-center gap-1`}>
                  {Object.entries(item.detailedRating!).map(([critId, score]) => {
                    const critName = criteriaList.find((c) => c.id === critId)?.name || critId;
                    return (
                      <span key={critId} className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-[color:var(--surface,var(--bg-surface))] text-ink-200 px-1.5 sm:px-2 py-0.5 rounded-lg border border-[color:var(--line-2,var(--border-dim))]">
                        {critName}: <strong className="text-[color:var(--red-hi,var(--color-1))] tabular-nums">{score}</strong>
                      </span>
                    );
                  })}
                </div>
              </>
            )}

            {item.note && (
              <div
                onClick={onToggleNote}
                className="mt-2.5 bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] border border-[color:var(--line-2,var(--border-dim))] hover:border-[color:var(--red, var(--color-1, #e8384f))]/40 border-l-4 border-l-[color:var(--red, var(--color-1, #e8384f))] rounded-xl px-3 py-2 relative cursor-pointer transition-all"
              >
                <div className="flex items-start gap-2">
                  <Quote size={13} className="text-[color:var(--red-hi,var(--color-1))] flex-shrink-0 mt-0.5 opacity-80" />
                  <p className={`text-xs sm:text-sm text-ink-100 italic leading-relaxed flex-1 min-w-0 ${isNoteExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-1'}`}>
                    {item.note}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 pt-2.5 sm:pt-0 border-t border-[color:var(--line,var(--border-dim))] sm:border-0 flex-shrink-0">
          {item.rating !== null ? (
            <div className="flex flex-col items-center sm:items-end gap-1.5">
              <div className="flex items-center gap-1 flex-wrap justify-center sm:justify-end">
                <RatingChangeChip rating={roundHalfRating(item.rating)} previousRating={item.previousRating} size="lg" />
                {!isSeries && duelRating !== null && Math.abs(duelRating - roundHalfRating(item.rating)) >= 0.5 && (
                  <span className={`${monoLabel} inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30`} title="Düello puanı">
                    <Swords size={11} /> {duelRating.toFixed(1)}
                  </span>
                )}
              </div>
              {isRewatch && previousWatch && (
                <span
                  className={`${monoLabel} inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-[color:var(--line-2,var(--border-dim))] text-ink-400 bg-transparent`}
                  title={
                    previousWatch.watchedAt
                      ? `Önceki izleme: ${formatDateTime(previousWatch.watchedAt)}`
                      : 'Önceki izleme'
                  }
                >
                  <Repeat size={10} className="opacity-70" />
                  Önceki izleme · ★ {roundHalfRating(previousWatch.rating).toFixed(1)}
                </span>
              )}
            </div>
          ) : null}

          <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-end">
            {!isSeries && movieData && onRewatch && (
              <button
                type="button"
                onClick={onRewatch}
                disabled={rewatch ? !rewatch.canRewatch : false}
                title={
                  rewatch && !rewatch.canRewatch
                    ? `Tekrar izlemek için ${formatRewatchRemaining(rewatch.remainingMs)} kaldı`
                    : 'Tekrar izleme modunda aç'
                }
                className={`flex items-center gap-1 text-xs font-bold uppercase tracking-wider px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-xl border transition-colors ${
                  rewatch && !rewatch.canRewatch
                    ? 'bg-[color:var(--surface,var(--bg-surface))] text-ink-500 border-[color:var(--line-2,var(--border-dim))] cursor-not-allowed'
                    : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/30'
                }`}
              >
                <Repeat size={13} /> <span>Tekrar İzle</span>
              </button>
            )}
            {!isSeries && movieData && rewatch && !rewatch.canRewatch && rewatch.lastWatchedAt && (
              <span className="text-[10px] font-semibold text-ink-400 basis-full text-right">
                Son izleme {formatDateTime(rewatch.lastWatchedAt)}{rewatch.fromArchive ? ' (arşiv)' : ''}
              </span>
            )}
            <button
              type="button"
              onClick={onSelectDetail}
              title="Künye"
              className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] text-ink-300 hover:text-white px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-xl border border-[color:var(--line-2,var(--border-dim))] transition-colors"
            >
              <Eye size={13} /> <span>Künye</span>
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider bg-[color:var(--surface,var(--bg-surface))] hover:bg-[color:var(--surface2,var(--bg-card))] text-ink-300 hover:text-[color:var(--red-hi,var(--color-1))] px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-xl border border-[color:var(--line-2,var(--border-dim))] transition-colors"
            >
              <Edit2 size={13} /> <span>Düzenle</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
