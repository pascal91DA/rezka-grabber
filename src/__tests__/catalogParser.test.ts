import { readFileSync } from 'fs';
import { join } from 'path';

import { parseCatalogPage } from '../services/rezkaService';
import { CATEGORIES, CONTENT_FILTERS, CONTENT_TYPES } from '../constants/categories';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// ─── Вспомогательные функции ──────────────────────────────────────────────

interface ItemOptions {
  dataUrl?: string;
  posterUrl?: string;
  title?: string;
  misc?: string;
  contentType?: string;
  rating?: string;
}

/** Создаёт HTML-блок одного элемента каталога */
function makeItemBlock({
  dataUrl = '/films/fantasy/12345-film-2024.html',
  posterUrl = '//cdn.rezka.ag/posters/12345.jpg',
  title = 'Тестовый фильм',
  misc = '2024, English',
  contentType = 'Фильм',
  rating = '7.9',
}: ItemOptions = {}): string {
  const miscHtml = misc ? `<div class="misc">${misc}</div>` : '';
  const entityHtml = contentType ? `<i class="entity">${contentType}</i>` : '';
  const ratingHtml = rating ? `<span class="b-category-bestrating">${rating}</span>` : '';
  const posterHtml = posterUrl ? `<img src="${posterUrl}" />` : '';
  return `<div class="b-content__inline_item" data-url="${dataUrl}">
  <div class="b-content__inline_item-link">${posterHtml}</div>
  <div class="b-content__inline_item-2">
    <a href="${dataUrl}">${title}</a>
    ${miscHtml}
    ${entityHtml}
  </div>
  ${ratingHtml}
</div>`;
}

function makePage(items: ItemOptions[]): string {
  return `<html><body><div class="b-content__inline_items">${items
    .map(makeItemBlock)
    .join('\n')}</div></body></html>`;
}

// ─── parseCatalogPage ─────────────────────────────────────────────────────

describe('parseCatalogPage', () => {
  it('возвращает пустой массив для пустого HTML', () => {
    expect(parseCatalogPage('')).toEqual([]);
    expect(parseCatalogPage('<html><body></body></html>')).toEqual([]);
  });

  it('парсит один элемент каталога', () => {
    const html = makePage([{}]);
    const result = parseCatalogPage(html);

    expect(result).toHaveLength(1);
    const movie = result[0];
    expect(movie.title).toBe('Тестовый фильм');
    expect(movie.contentType).toBe('Фильм');
    expect(movie.rating).toBe('7.9');
    expect(movie.year).toBe('2024');
  });

  it('парсит несколько элементов каталога', () => {
    const html = makePage([
      { dataUrl: '/films/1-first.html', title: 'Первый' },
      { dataUrl: '/films/2-second.html', title: 'Второй' },
      { dataUrl: '/series/3-third.html', title: 'Третий' },
    ]);
    const result = parseCatalogPage(html);

    expect(result).toHaveLength(3);
    expect(result[0].title).toBe('Первый');
    expect(result[1].title).toBe('Второй');
    expect(result[2].title).toBe('Третий');
  });

  it('добавляет https: к URL постера начинающемуся с //', () => {
    const html = makePage([{ posterUrl: '//cdn.rezka.ag/posters/test.jpg' }]);
    const result = parseCatalogPage(html);

    expect(result[0].poster).toBe('https://cdn.rezka.ag/posters/test.jpg');
  });

  it('не изменяет уже абсолютный URL постера', () => {
    const html = makePage([{ posterUrl: 'https://cdn.rezka.ag/posters/test.jpg' }]);
    const result = parseCatalogPage(html);

    expect(result[0].poster).toBe('https://cdn.rezka.ag/posters/test.jpg');
  });

  it('правильно формирует fullUrl для относительного data-url', () => {
    const html = makePage([{ dataUrl: '/films/fantasy/99-some-film.html' }]);
    const result = parseCatalogPage(html);

    expect(result[0].url).toBe('https://rezka.ag/films/fantasy/99-some-film.html');
  });

  it('не изменяет уже абсолютный data-url', () => {
    const html = makePage([{ dataUrl: 'https://rezka.ag/films/1-film.html' }]);
    const result = parseCatalogPage(html);

    expect(result[0].url).toBe('https://rezka.ag/films/1-film.html');
  });

  it('использует последний сегмент data-url как id', () => {
    const html = makePage([{ dataUrl: '/films/fantasy/86824-legenda-2025.html' }]);
    const result = parseCatalogPage(html);

    expect(result[0].id).toBe('86824-legenda-2025.html');
  });

  it('извлекает описание из блока misc', () => {
    const html = makePage([{ misc: '2023, Фэнтези, Боевик' }]);
    const result = parseCatalogPage(html);

    expect(result[0].description).toBe('2023, Фэнтези, Боевик');
  });

  it('description undefined если блок misc отсутствует', () => {
    const html = makePage([{ misc: '' }]);
    const result = parseCatalogPage(html);

    expect(result[0].description).toBeUndefined();
  });

  it('извлекает год из строки misc', () => {
    const html = makePage([{ misc: 'Комедия, 2021, США' }]);
    const result = parseCatalogPage(html);

    expect(result[0].year).toBe('2021');
  });

  it('year undefined если в misc нет четырёхзначного числа', () => {
    const html = makePage([{ misc: 'Комедия, США' }]);
    const result = parseCatalogPage(html);

    expect(result[0].year).toBeUndefined();
  });

  it('contentType undefined если тег entity отсутствует', () => {
    const html = makePage([{ contentType: '' }]);
    const result = parseCatalogPage(html);

    expect(result[0].contentType).toBeUndefined();
  });

  it('пропускает элемент без title', () => {
    // Создаём блок без тега <a>
    const html = `<div class="b-content__inline_item" data-url="/films/1-no-title.html">
  <div class="b-content__inline_item-2"></div>
</div>`;
    const result = parseCatalogPage(html);

    expect(result).toHaveLength(0);
  });

  it('poster undefined если тег img отсутствует', () => {
    const html = makePage([{ posterUrl: '' }]);
    const result = parseCatalogPage(html);

    expect(result[0].poster).toBeUndefined();
  });

  it('rating undefined если рейтинг отсутствует', () => {
    const html = makePage([{ rating: '' }]);
    const result = parseCatalogPage(html);

    expect(result[0].rating).toBeUndefined();
  });

  it('strips HTML-теги из misc при формировании description', () => {
    const html = makePage([{ misc: '<span>2022</span>, <b>Драма</b>' }]);
    const result = parseCatalogPage(html);

    expect(result[0].description).toBe('2022 , Драма');
    expect(result[0].year).toBe('2022');
  });
});

// ─── CATEGORIES ───────────────────────────────────────────────────────────

describe('CATEGORIES', () => {
  it('содержит по категории на каждую пару тип × фильтр', () => {
    expect(CATEGORIES).toHaveLength(CONTENT_TYPES.length * CONTENT_FILTERS.length);
    expect(CATEGORIES).toHaveLength(15);
  });

  it('все категории имеют непустой label', () => {
    CATEGORIES.forEach((cat) => {
      expect(cat.label.trim().length).toBeGreaterThan(0);
    });
  });

  it('все категории имеют непустой basePath', () => {
    CATEGORIES.forEach((cat) => {
      expect(cat.basePath.trim().length).toBeGreaterThan(0);
    });
  });

  it('все категории имеют непустой filter', () => {
    CATEGORIES.forEach((cat) => {
      expect(cat.filter.trim().length).toBeGreaterThan(0);
    });
  });

  it('первые 3 категории используют basePath "new"', () => {
    const newCats = CATEGORIES.slice(0, 3);
    newCats.forEach((cat) => {
      expect(cat.basePath).toBe('new');
    });
  });

  it('присутствуют фильтры last, popular, watching', () => {
    const filters = CATEGORIES.map((c) => c.filter);
    expect(filters).toContain('last');
    expect(filters).toContain('popular');
    expect(filters).toContain('watching');
  });

  it('все labels уникальны', () => {
    const labels = CATEGORIES.map((c) => c.label);
    const unique = new Set(labels);
    expect(unique.size).toBe(CATEGORIES.length);
  });

  it('категории содержат films, series, cartoons, animation', () => {
    const paths = CATEGORIES.map((c) => c.basePath);
    expect(paths).toContain('films');
    expect(paths).toContain('series');
    expect(paths).toContain('cartoons');
    expect(paths).toContain('animation');
  });

  it('категория "Все Последние" — первая', () => {
    expect(CATEGORIES[0].label).toBe('Все Последние');
    expect(CATEGORIES[0].basePath).toBe('new');
    expect(CATEGORIES[0].filter).toBe('last');
  });
});

// ─── CONTENT_FILTERS / CONTENT_TYPES ──────────────────────────────────────

describe('CONTENT_FILTERS', () => {
  it('первый фильтр — "Последние" (last), он выбран по умолчанию', () => {
    expect(CONTENT_FILTERS[0]).toEqual({ label: 'Последние', filter: 'last' });
  });

  it('каждый фильтр есть среди фильтров реальной страницы rezka.ag', () => {
    const siteFilters = [...REAL_PAGE.matchAll(/\?filter=(\w+)"/g)].map((match) => match[1]);
    CONTENT_FILTERS.forEach(({ filter }) => {
      expect(siteFilters).toContain(filter);
    });
  });
});

describe('CONTENT_TYPES', () => {
  it('первый тип — "Все" с basePath "new"', () => {
    expect(CONTENT_TYPES[0]).toEqual({ label: 'Все', basePath: 'new' });
  });

  it('basePath уникальны', () => {
    const paths = CONTENT_TYPES.map((t) => t.basePath);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

// ─── parseCatalogPage на реальной разметке ────────────────────────────────

const REAL_PAGE = readFileSync(join(__dirname, 'fixtures', 'rezka-catalog-page.html'), 'utf8');

describe('parseCatalogPage — реальная страница rezka.ag', () => {
  const movies = parseCatalogPage(REAL_PAGE);

  it('находит все элементы каталога и не цепляет навигацию', () => {
    expect(movies.map((m) => m.title)).toEqual([
      'День солнца',
      'ЛудлВилль',
      'Серафина из Санлиса',
      'Причина полюбить её',
    ]);
  });

  it('берёт url, id и постер из блока', () => {
    expect(movies[0]).toMatchObject({
      id: '57976-den-solnca-2019.html',
      url: 'https://rezka.ag/series/melodrama/57976-den-solnca-2019.html',
      poster: 'https://static.hdrezka.ac/i/2023/6/2/rb2641279e96dfv85y28o.jpg',
    });
  });

  it('определяет тип контента из <i class="entity">', () => {
    expect(movies.map((m) => m.contentType)).toEqual(['Сериал', 'Мультфильм', 'Фильм', 'Аниме']);
  });

  it('берёт описание и год из <div> под названием', () => {
    expect(movies[0].description).toBe('2019, Украина, Мелодрамы');
    expect(movies[0].year).toBe('2019');
    expect(movies[1].description).toBe('2023 - ..., Россия, Приключения');
    expect(movies[1].year).toBe('2023');
  });

  it('rating отсутствует — на странице каталога его нет', () => {
    movies.forEach((m) => expect(m.rating).toBeUndefined());
  });
});
