import { useOverlayRegistration } from '../context/UiOverlayContext';
import { useMemo, useState } from 'react';
import { X, Plus, Boxes, Clock, Search, Loader2, Image as ImageIcon, Users, User, History, Check } from 'lucide-react';
import { useApp, resolveTMDBGenres } from '../context/AppContext';
import { normalize } from '../lib/utils';
import { buildLibraryLookup, getExistingStatus } from '../lib/libraryLookup';
import { searchTMDB, type TMDBResult } from '../lib/tmdb';
import type { WatchProvider } from '../types';
import { handleImgFallback } from '../lib/selectors';

interface Props {
  onClose: () => void;
}

export default function AddMovieModal({ onClose }: Props) {
  useOverlayRegistration();
  const { data, addMovie, addCollection, showToast } = useApp();
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [runtime, setRuntime] = useState<string>('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [useCollection, setUseCollection] = useState(false);
  const [assignToPastCollection, setAssignToPastCollection] = useState(false);
  const [collectionMode, setCollectionMode] = useState<'select' | 'new'>('select');
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const [newCollectionName, setNewCollectionName] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<TMDBResult[]>([]);
  const [quickAddingId, setQuickAddingId] = useState<number | null>(null);
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [overview, setOverview] = useState('');
  const [tmdbId, setTmdbId] = useState<number | undefined>();
  
  // İzleme linki ve Sinema Kartı (Künye/DNA) verilerini hafızada tut
  const [imdbId, setImdbId] = useState<string | undefined>();
  const [watchProviders, setWatchProviders] = useState<WatchProvider[]>([]);
  const [directors, setDirectors] = useState<string[]>([]);
  const [cast, setCast] = useState<string[]>([]);
  const [studios, setStudios] = useState<string[]>([]);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [originalLanguage, setOriginalLanguage] = useState<string | undefined>();

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    const results = await searchTMDB(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  };

  const libraryLookup = useMemo(() => buildLibraryLookup(data), [data.movies, data.series, data.removedSeriesTitles]);

  const handleQuickAdd = (movie: TMDBResult) => {
    if (quickAddingId !== null) return;
    const status = getExistingStatus(libraryLookup, { id: movie.id, title: movie.title }, 'movie');
    if (status.exists) {
      showToast(`"${movie.title}" zaten listende.`, 'info');
      return;
    }
    setQuickAddingId(movie.id);
    try {
      const mappedGenres = resolveTMDBGenres(movie.genres, data.genres);
      const ok = addMovie(
        movie.title,
        movie.year,
        mappedGenres,
        null,
        movie.runtime,
        movie.posterUrl,
        movie.overview,
        movie.id,
        movie.imdbId,
        movie.watchProviders || [],
        {
          directors: movie.directors || [],
          cast: movie.cast || [],
          studios: movie.studios || [],
          keywords: movie.keywords || [],
          originalLanguage: movie.originalLanguage,
          inPastQueue: false,
        }
      );
      if (ok) showToast(`"${movie.title}" listene hızlıca eklendi.`, 'success');
      else showToast(`"${movie.title}" zaten listende.`, 'info');
    } catch {
      showToast(`"${movie.title}" eklenemedi. Tekrar dene.`, 'error');
    } finally {
      setQuickAddingId(null);
    }
  };

  const handleSelectMovie = (movie: TMDBResult) => {
    setTitle(movie.title);
    setYear(movie.year);
    if (movie.runtime) setRuntime(movie.runtime.toString());
    setPosterUrl(movie.posterUrl);
    setOverview(movie.overview);
    setTmdbId(movie.id);
    
    // İzleme ve Künye Verilerini çek
    setImdbId(movie.imdbId);
    setWatchProviders(movie.watchProviders || []);
    setDirectors(movie.directors || []);
    setCast(movie.cast || []);
    setStudios(movie.studios || []);
    setKeywords(movie.keywords || []);
    setOriginalLanguage(movie.originalLanguage);
    
    // Tür eşleştirmesi
    const mappedIncoming = resolveTMDBGenres(movie.genres, data.genres);
    const newGenres = new Set([...selectedGenres, ...mappedIncoming]);
    setSelectedGenres(Array.from(newGenres));
    
    setSearchResults([]);
    setSearchQuery('');
  };

  const toggleGenre = (g: string) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const handleSubmit = () => {
    if (!title.trim()) return;
    let collectionId: string | null = null;

    if (useCollection) {
      if (collectionMode === 'new' && newCollectionName.trim()) {
        const existing = data.collections.find((c) => normalize(c.name) === normalize(newCollectionName));
        if (existing) {
          collectionId = existing.id;
        } else {
          collectionId = addCollection(newCollectionName);
        }
      } else if (collectionMode === 'select' && selectedCollectionId) {
        collectionId = selectedCollectionId;
      }
    }
    
    const runtimeNum = runtime ? parseInt(runtime, 10) : undefined;
    
    const ok = addMovie(
      title, 
      year, 
      selectedGenres, 
      collectionId, 
      runtimeNum, 
      posterUrl, 
      overview, 
      tmdbId, 
      imdbId, 
      watchProviders,
      {
        directors,
        cast,
        studios,
        keywords,
        originalLanguage,
        inPastQueue: assignToPastCollection,
      }
    );
    if (ok) onClose();
  };

  const displayedGenres = Array.from(new Set([...data.genres, ...selectedGenres])).sort();

  return (
    <div className="sv-modal-scrim fixed inset-0 z-[110] flex items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="sv-modal-surface relative rounded-none sm:rounded-2xl w-full max-w-2xl h-[100dvh] sm:h-auto max-h-none sm:max-h-[min(90dvh,100%)] overflow-hidden flex flex-col [padding-top:env(safe-area-inset-top)] [padding-bottom:env(safe-area-inset-bottom)] sm:!pt-0 sm:!pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sv-modal-hairline h-px w-full shrink-0" />
        <button
          onClick={onClose}
          data-snd="close"
          className="sv-modal-close sm:hidden fixed top-3 right-3 z-30 w-10 h-10 rounded-full bg-ink-800/90 border border-ink-700 text-ink-300 flex items-center justify-center backdrop-blur-md"
          aria-label="Kapat"
        >
          <X size={20} />
        </button>

        <div className="flex flex-1 min-h-0 flex-col">
          <div className="flex items-center justify-between px-3.5 py-2.5 pr-14 sm:p-5 sm:pr-5 border-b border-[color:var(--line-2)] shrink-0 z-20">
            <h2 className="sv-text text-lg font-semibold flex items-center gap-2">
              <Plus size={20} className="sv-accent" /> Film Ekle
            </h2>
            <button onClick={onClose} data-snd="close" aria-label="Kapat" className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl sv-muted hover:text-[color:var(--text-main)] transition-colors">
              <X size={22} />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 sm:p-5 space-y-4 sm:space-y-6">
          <div className="sv-panel p-4 rounded-xl">
            <label className="block text-sm font-semibold sv-accent mb-2">🔍 İnternetten Otomatik Bul (TMDB)</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Film adını yazın..."
                  className="w-full bg-ink-900 border border-ink-700 rounded-lg pl-9 pr-4 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-gold-500/50 transition-colors"
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
              </div>
              <button
                onClick={handleSearch}
                disabled={isSearching || !searchQuery.trim()}
                className="sv-btn-accent min-h-11 px-5 rounded-lg font-semibold transition-colors disabled:opacity-50 flex items-center justify-center min-w-[100px]"
              >
                {isSearching ? <Loader2 size={18} className="animate-spin" /> : 'Ara'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {searchResults.map((m) => {
                  const status = getExistingStatus(libraryLookup, { id: m.id, title: m.title }, 'movie');
                  const isQuickAdding = quickAddingId === m.id;
                  return (
                    <div
                      key={m.id}
                      className="flex flex-col bg-ink-900 rounded-lg overflow-hidden border border-ink-700 hover:border-gold-500/50 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectMovie(m)}
                        className="flex flex-col text-left group w-full"
                      >
                        <div className="aspect-[2/3] w-full bg-ink-950 flex items-center justify-center relative overflow-hidden">
                          {m.posterUrl ? (
                            <img loading="lazy" decoding="async" src={m.posterUrl} alt={m.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" onError={handleImgFallback} />
                          ) : (
                            <ImageIcon size={24} className="text-ink-700" />
                          )}
                        </div>
                        <div className="p-2 pb-1">
                          <div className="font-semibold text-ink-100 text-xs line-clamp-1">{m.title}</div>
                          <div className="text-[10px] text-ink-400 mt-0.5">{m.year || 'Bilinmiyor'}</div>
                        </div>
                      </button>
                      {status.exists ? (
                        <div className="mx-2 mb-2 min-h-8 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[10.5px] font-black flex items-center justify-center gap-1">
                          <Check size={12} strokeWidth={3} /> Listende
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(m)}
                          disabled={quickAddingId !== null}
                          aria-label={`${m.title} filmini hızlı ekle`}
                          className="mx-2 mb-2 min-h-10 rounded-md bg-gold-500/15 border border-gold-500/35 text-gold-300 hover:bg-gold-500/25 text-[10.5px] font-black flex items-center justify-center gap-1 transition-colors disabled:opacity-50"
                        >
                          {isQuickAdding ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} strokeWidth={3} />}
                          {isQuickAdding ? 'Ekleniyor...' : 'Hızlı Ekle'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 opacity-50">
            <div className="flex-1 h-px bg-ink-700" />
            <span className="text-xs font-semibold text-ink-400 uppercase">Manuel Doldur</span>
            <div className="flex-1 h-px bg-ink-700" />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-300 mb-1.5">Film Adı</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="örn. Inception"
              className="w-full bg-ink-800 border border-ink-700 rounded-lg px-4 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-ink-500 transition-colors"
            />
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink-300 mb-1.5">Çıkış Yılı</label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="örn. 2010"
                className="w-full bg-ink-800 border border-ink-700 rounded-lg px-4 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-ink-500 transition-colors"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-ink-300 mb-1.5">
                <Clock size={16} className="text-ink-400" />
                Süre (Dakika)
              </label>
              <input
                type="number"
                value={runtime}
                onChange={(e) => setRuntime(e.target.value)}
                placeholder="örn. 148"
                className="w-full bg-ink-800 border border-ink-700 rounded-lg px-4 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-ink-500 transition-colors"
              />
            </div>
          </div>

          {posterUrl && (
            <div className="flex items-start gap-3 p-3.5 bg-ink-800/40 rounded-xl border border-gold-500/30">
              <img loading="lazy" decoding="async" src={posterUrl} alt="Afiş" className="w-12 h-18 rounded-lg object-cover shadow-md flex-shrink-0"  onError={handleImgFallback}/>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-xs font-bold text-gold-400">Künye Bilgileri Hazır!</div>
                <div className="text-[11px] text-ink-300 line-clamp-2">{overview}</div>
                {directors.length > 0 && (
                  <div className="text-[10px] text-ink-400 flex items-center gap-1 pt-0.5">
                    <User size={11} className="text-gold-400" /> <span className="font-semibold text-ink-200">Yönetmen:</span> {directors.slice(0, 2).join(', ')}
                  </div>
                )}
                {cast.length > 0 && (
                  <div className="text-[10px] text-ink-400 flex items-center gap-1">
                    <Users size={11} className="text-gold-400" /> <span className="font-semibold text-ink-200">Oyuncular:</span> {cast.slice(0, 3).join(', ')}
                  </div>
                )}
              </div>
              <button 
                onClick={() => { 
                  setPosterUrl(null); 
                  setOverview(''); 
                  setTmdbId(undefined); 
                  setImdbId(undefined); 
                  setWatchProviders([]);
                  setDirectors([]);
                  setCast([]);
                  setStudios([]);
                  setKeywords([]);
                  setOriginalLanguage(undefined);
                }} 
                className="text-xs text-red-400 hover:underline px-2 flex-shrink-0"
              >
                Kaldır
              </button>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-ink-300 mb-2">Türler</label>
            <div className="flex flex-wrap gap-2">
              {displayedGenres.map((g) => (
                <button
                  key={g}
                  onClick={() => toggleGenre(g)}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all ${
                    selectedGenres.includes(g)
                      ? 'bg-ink-100 text-ink-900'
                      : 'bg-ink-800 text-ink-400 hover:bg-ink-700 hover:text-ink-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAssignToPastCollection(!assignToPastCollection)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border transition-all ${
                  assignToPastCollection
                    ? 'border-violet-500 bg-violet-500/20 text-violet-200 font-semibold'
                    : 'border-ink-700 bg-ink-800/50 text-ink-400 hover:text-ink-200'
                }`}
              >
                <History size={18} className={assignToPastCollection ? 'text-violet-300' : ''} />
                <span className="text-sm font-medium">Önceden İzlenenler Koleksiyonuna Ekle</span>
                {assignToPastCollection && <Check size={15} className="text-violet-300" />}
              </button>

              <button
                type="button"
                onClick={() => setUseCollection(!useCollection)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border transition-all ${
                  useCollection
                    ? 'border-ink-500 bg-ink-800 text-ink-100'
                    : 'border-ink-700 bg-ink-800/50 text-ink-400 hover:text-ink-200'
                }`}
              >
                <Boxes size={18} />
                <span className="text-sm font-medium">Koleksiyon / Seri</span>
              </button>
            </div>
            {useCollection && (
              <div className="mt-3 space-y-3 pl-2 border-l-2 border-ink-700">
                <div className="flex gap-2">
                  <button
                    onClick={() => setCollectionMode('select')}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      collectionMode === 'select' ? 'bg-ink-700 text-ink-100' : 'text-ink-500 hover:text-ink-300'
                    }`}
                  >
                    Mevcut Koleksiyon
                  </button>
                  <button
                    onClick={() => setCollectionMode('new')}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      collectionMode === 'new' ? 'bg-ink-700 text-ink-100' : 'text-ink-500 hover:text-ink-300'
                    }`}
                  >
                    Yeni Koleksiyon
                  </button>
                </div>
                {collectionMode === 'select' ? (
                  data.collections.length > 0 ? (
                    <select
                      value={selectedCollectionId}
                      onChange={(e) => setSelectedCollectionId(e.target.value)}
                      className="w-full bg-ink-800 border border-ink-700 rounded-lg px-4 py-2.5 text-ink-100 focus:outline-none focus:border-ink-500"
                    >
                      <option value="">Koleksiyon seç...</option>
                      {data.collections.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-sm text-ink-500">Henüz koleksiyon yok. Yeni koleksiyon oluşturun.</p>
                  )
                ) : (
                  <input
                    type="text"
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder="Koleksiyon adı (örn. Marvel Evreni)"
                    className="w-full bg-ink-800 border border-ink-700 rounded-lg px-4 py-2.5 text-ink-100 placeholder-ink-500 focus:outline-none focus:border-ink-500 transition-colors"
                  />
                )}
              </div>
            )}
          </div>
        </div>

          <div className="p-5 border-t border-[color:var(--line-2)] z-10 shrink-0">
          <button
            onClick={handleSubmit}
            disabled={!title.trim()}
            className="sv-btn-accent w-full min-h-11 flex items-center justify-center gap-2 rounded-xl py-3 font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus size={20} />
            Film Ekle
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}