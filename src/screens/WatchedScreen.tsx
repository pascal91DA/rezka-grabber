import React from 'react';
import { SavedMovie, SavedMovieList } from '../components/SavedMovieList';
import { WatchedService } from '../services/watchedService';

async function loadWatched(): Promise<SavedMovie[]> {
  WatchedService.invalidateCache();
  const items = await WatchedService.getAll();
  return items.map(({ watchedAt, ...item }) => ({ ...item, date: watchedAt }));
}

const removeWatched = (id: string) => WatchedService.remove(id);

export const WatchedScreen: React.FC = () => (
  <SavedMovieList
    load={loadWatched}
    remove={removeWatched}
    removeTitle="Удалить из просмотренного?"
    emptyText="Список просмотренного пуст"
    emptyHint={
      'Долгое нажатие на постер → «Отметить как просмотренное»\nили меню ⋮ → «Добавить в список» на экране фильма'
    }
  />
);
