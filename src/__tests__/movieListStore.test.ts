import AsyncStorage from '@react-native-async-storage/async-storage';
import { MovieListStore, movieKey } from '../services/movieListStore';
import { BlacklistService } from '../services/blacklistService';
import { WatchedService } from '../services/watchedService';
import { WatchLaterService } from '../services/watchLaterService';
import { Movie } from '../types/Movie';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const movie = (id: string, title = 'Фильм'): Movie => ({
  id,
  title,
  url: `https://rezka.ag/films/drama/${id}`,
});

interface TestItem {
  id: string;
  title: string;
}

const makeStore = (newestFirst: boolean) =>
  new MovieListStore<TestItem>({
    storageKey: 'test_list',
    newestFirst,
    toItem: (m) => ({ id: m.id, title: m.title }),
  });

beforeEach(() => {
  (AsyncStorage as any).__INTERNAL_MOCK_STORAGE__ = {};
  for (const store of [BlacklistService, WatchedService, WatchLaterService]) {
    store.invalidateCache();
  }
});

describe('movieKey', () => {
  it('берёт числовой id rezka из начала slug', () => {
    expect(movieKey('76-hodyachie-mertvecy-2010.html')).toBe('76');
    expect(movieKey('76-hodyachie-mertvecy-2010-latest.html')).toBe('76');
  });

  it('оставляет id без числового префикса как есть', () => {
    expect(movieKey('movie-3')).toBe('movie-3');
    expect(movieKey('76')).toBe('76');
  });
});

describe('MovieListStore', () => {
  it('добавляет новые в начало при newestFirst', async () => {
    const store = makeStore(true);
    await store.add(movie('1-a.html', 'A'));
    await store.add(movie('2-b.html', 'B'));
    expect((await store.getAll()).map((i) => i.title)).toEqual(['B', 'A']);
  });

  it('добавляет новые в конец без newestFirst', async () => {
    const store = makeStore(false);
    await store.add(movie('1-a.html', 'A'));
    await store.add(movie('2-b.html', 'B'));
    expect((await store.getAll()).map((i) => i.title)).toEqual(['A', 'B']);
  });

  it('не дублирует тайтл, открытый под другим slug', async () => {
    const store = makeStore(true);
    await store.add(movie('76-hodyachie-mertvecy-2010.html'));
    await store.add(movie('76-hodyachie-mertvecy-2010-latest.html'));
    expect(await store.getAll()).toHaveLength(1);
  });

  it('has и remove находят тайтл по другому slug', async () => {
    const store = makeStore(true);
    await store.add(movie('76-hodyachie-mertvecy-2010.html'));
    expect(await store.has('76-hodyachie-mertvecy-2010-latest.html')).toBe(true);

    await store.remove('76-hodyachie-mertvecy-2010-latest.html');
    expect(await store.has('76-hodyachie-mertvecy-2010.html')).toBe(false);
    expect(await store.getAll()).toEqual([]);
  });

  it('getKeys возвращает ключи для фильтрации выдачи', async () => {
    const store = makeStore(true);
    await store.add(movie('76-hodyachie-mertvecy-2010-latest.html'));
    await store.add(movie('movie-3'));
    expect(await store.getKeys()).toEqual(new Set(['76', 'movie-3']));
  });

  it('сохраняет список в AsyncStorage и читает его после сброса кэша', async () => {
    const store = makeStore(true);
    await store.add(movie('1-a.html', 'A'));
    store.invalidateCache();
    expect(JSON.parse((await AsyncStorage.getItem('test_list'))!)).toEqual([
      { id: '1-a.html', title: 'A' },
    ]);
    expect(await store.getAll()).toEqual([{ id: '1-a.html', title: 'A' }]);
  });

  it('при битом JSON в хранилище возвращает пустой список', async () => {
    await AsyncStorage.setItem('test_list', '{not json');
    expect(await makeStore(true).getAll()).toEqual([]);
  });
});

describe('списки приложения', () => {
  it('читают данные, сохранённые прежними версиями, по старым ключам', async () => {
    await AsyncStorage.setItem(
      'blacklist_v1',
      JSON.stringify([{ id: '5-x.html', title: 'X', url: 'u', addedAt: 1 }]),
    );
    await AsyncStorage.setItem(
      'watched_v1',
      JSON.stringify([{ id: '6-y.html', title: 'Y', url: 'u', watchedAt: 2 }]),
    );
    expect(await BlacklistService.has('5-x-latest.html')).toBe(true);
    expect(await WatchedService.has('6-y.html')).toBe(true);
  });

  it('«Посмотреть позже» хранится отдельно и не влияет на другие списки', async () => {
    await WatchLaterService.add({ ...movie('7-z.html', 'Z'), poster: 'https://p/z.jpg' });
    expect(await WatchLaterService.getAll()).toEqual([
      expect.objectContaining({ id: '7-z.html', title: 'Z', poster: 'https://p/z.jpg' }),
    ]);
    expect(await WatchedService.has('7-z.html')).toBe(false);
    expect(await BlacklistService.has('7-z.html')).toBe(false);
    expect(await AsyncStorage.getItem('watch_later_v1')).not.toBeNull();
  });
});
