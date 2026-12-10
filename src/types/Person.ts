import { Movie } from './Movie';

/** Ссылка на человека (актёр, режиссёр) со страницы тайтла */
export interface PersonRef {
  /** id на сайте: 15798 из /person/15798-li-peys/ */
  id: string;
  name: string;
  /** Адрес страницы человека: https://rezka.ag/person/15798-li-peys/ */
  url: string;
  photo?: string;
  /** «Актер», «Актриса», «Режиссер» — как на сайте */
  job?: string;
}

/** Одна карьера на странице человека: «Актер», «Режиссер», «Сценарист»… */
export interface PersonCareer {
  title: string;
  /** «В базе 20 фильмов и 4 сериала» */
  stats?: string;
  movies: Movie[];
}

export interface PersonPage {
  name: string;
  originalName?: string;
  photo?: string;
  /** Дата и место рождения, рост — строки таблицы в порядке сайта */
  info: { label: string; value: string }[];
  careers: PersonCareer[];
}
