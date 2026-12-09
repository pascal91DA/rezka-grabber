import { MovieListStore } from './movieListStore';

export interface WatchLaterItem {
  id: string;
  title: string;
  url: string;
  poster?: string;
  originalTitle?: string;
  year?: string;
  rating?: string;
  addedAt: number;
}

/** «Посмотреть позже»: закладки, из выдачи не скрываются. */
export const WatchLaterService = new MovieListStore<WatchLaterItem>({
  storageKey: 'watch_later_v1',
  newestFirst: true,
  toItem: (movie) => ({
    id: movie.id,
    title: movie.title,
    url: movie.url,
    poster: movie.poster,
    originalTitle: movie.originalTitle,
    year: movie.year,
    rating: movie.rating,
    addedAt: Date.now(),
  }),
});
