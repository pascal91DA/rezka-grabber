import { MovieListStore } from './movieListStore';

export interface WatchedItem {
  id: string;
  title: string;
  url: string;
  poster?: string;
  watchedAt: number;
}

/** Просмотренные тайтлы: как и чёрный список, скрываются из поиска и новинок. */
export const WatchedService = new MovieListStore<WatchedItem>({
  storageKey: 'watched_v1',
  newestFirst: true,
  toItem: (movie) => ({
    id: movie.id,
    title: movie.title,
    url: movie.url,
    poster: movie.poster,
    watchedAt: Date.now(),
  }),
});
