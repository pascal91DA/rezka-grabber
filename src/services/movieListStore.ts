import AsyncStorage from '@react-native-async-storage/async-storage';
import { Movie } from '../types/Movie';

/**
 * Ключ тайтла для сравнения: числовой id rezka из начала slug.
 * Одна страница встречается под разными slug — из каталога
 * «76-hodyachie-mertvecy-2010.html», из блока франшизы
 * «76-hodyachie-mertvecy-2010-latest.html», — а id у неё один.
 */
export function movieKey(id: string): string {
  return id.match(/^(\d+)-/)?.[1] ?? id;
}

interface MovieListOptions<T> {
  /** Ключ в AsyncStorage; менять нельзя — потеряются сохранённые списки */
  storageKey: string;
  toItem: (movie: Movie) => T;
  /** Новые в начало списка (иначе — в конец) */
  newestFirst: boolean;
}

/**
 * Сохранённый список тайтлов (чёрный список, просмотрено, посмотреть позже).
 * Тайтлы сравниваются по movieKey, поэтому повторное добавление того же
 * фильма под другим slug ничего не дублирует.
 */
export class MovieListStore<T extends { id: string }> {
  private cache: T[] | null = null;

  constructor(private readonly options: MovieListOptions<T>) {}

  async getAll(): Promise<T[]> {
    if (this.cache) return this.cache;
    try {
      const raw = await AsyncStorage.getItem(this.options.storageKey);
      this.cache = raw ? JSON.parse(raw) : [];
    } catch {
      this.cache = [];
    }
    return this.cache!;
  }

  async add(movie: Movie): Promise<void> {
    const list = await this.getAll();
    const key = movieKey(movie.id);
    if (list.some((i) => movieKey(i.id) === key)) return;
    const item = this.options.toItem(movie);
    await this.save(this.options.newestFirst ? [item, ...list] : [...list, item]);
  }

  async remove(id: string): Promise<void> {
    const list = await this.getAll();
    const key = movieKey(id);
    await this.save(list.filter((i) => movieKey(i.id) !== key));
  }

  async has(id: string): Promise<boolean> {
    const list = await this.getAll();
    const key = movieKey(id);
    return list.some((i) => movieKey(i.id) === key);
  }

  /** Ключи (movieKey) всех тайтлов списка — для фильтрации выдачи. */
  async getKeys(): Promise<Set<string>> {
    const list = await this.getAll();
    return new Set(list.map((i) => movieKey(i.id)));
  }

  invalidateCache(): void {
    this.cache = null;
  }

  private async save(list: T[]): Promise<void> {
    this.cache = list;
    await AsyncStorage.setItem(this.options.storageKey, JSON.stringify(list));
  }
}
