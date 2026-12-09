import { MovieListStore } from './movieListStore';

export interface BlacklistItem {
  id: string;
  title: string;
  url: string;
  poster?: string;
  addedAt: number;
}

/** Скрытые тайтлы: не показываются в поиске и новинках. */
export const BlacklistService = new MovieListStore<BlacklistItem>({
  storageKey: 'blacklist_v1',
  newestFirst: false,
  toItem: (movie) => ({
    id: movie.id,
    title: movie.title,
    url: movie.url,
    poster: movie.poster,
    addedAt: Date.now(),
  }),
});
