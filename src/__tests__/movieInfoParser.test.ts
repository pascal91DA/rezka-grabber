import { parseMovieInfo } from '../services/rezkaService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Фрагмент реальной страницы rezka.ag («Ходячие мертвецы»), актёры и режиссёры сокращены
const SERIES_HTML = `
<meta property="og:image" content="https://static.hdrezka.ac/i/2021/8/15/w52522de3cc1bzi34u37w.jpg" />
<div class="b-post__title"> <h1 itemprop="name">Ходячие мертвецы</h1> </div>
<div class="b-post__origtitle" itemprop="alternativeHeadline">The Walking Dead</div>
<div class="b-post__infolast">Завершен (все серии)</div>
<div class="b-post__infotable clearfix"> <div class="b-post__infotable_left"> <div class="b-sidecover"> <a href="https://static.hdrezka.ac/i/2021/8/15/m7ac0ce12edf8el45t97o.png" target="_blank" data-imagelightbox="cover"><img itemprop="image" src="https://static.hdrezka.ac/i/2021/8/15/v7592ffc0208ani41t17j.jpg" width="100%" alt="Смотреть" /></a> </div> </div>
<div class="b-post__infotable_right"> <div class="b-post__infotable_right_inner"> <table class="b-post__info">
<tr> <td class="l"><h2>Рейтинги</h2>:</td> <td> <span class="b-post__info_rates imdb"><a href="/help/x/" target="_blank" rel="nofollow">IMDb</a>: <span class="bold">8.1</span> <i>(1 224 234)</i></span> <span class="b-post__info_rates kp"><a href="/help/y/" target="_blank" rel="nofollow">Кинопоиск</a>: <span class="bold">8.03</span> <i>(665 140)</i></span> </td> </tr>
<tr> <td class="l"><h2>Входит в списки</h2>:</td> <td class="rd"><a href="https://rezka.ag/series/best/horror/2010/">Лучшие сериалы ужасы 2010 года</a> (1 место)<br /><a href="https://rezka.ag/series/best/thriller/2010/">Лучшие сериалы триллеры 2010 года</a> (3 место)</td> </tr>
<tr> <td class="l"><h2>Слоган</h2>:</td> <td>&laquo;Начало конца&raquo;</td> </tr>
<tr> <td class="l"><h2>Дата выхода</h2>:</td> <td>31 октября <a href="https://rezka.ag/year/2010/">2010 года</a></td> </tr>
<tr> <td class="l"><h2>Страна</h2>:</td> <td><a href="https://rezka.ag/country/%D0%A1%D0%A8%D0%90/">США</a></td> </tr>
<tr> <td class="l"><h2>Режиссер</h2>:</td> <td> <div class="persons-list-holder"> <span class="item"><span class="person-name-item" itemprop="director" itemscope itemtype="http://schema.org/Person" data-id="1737" data-pid="76" data-photo="x.jpg" data-job="Режиссер"><a href="https://rezka.ag/person/1737-greg-nikotero/" itemprop="url"><span itemprop="name">Грег Никотеро</span></a></span>,</span> <span class="item"><span class="person-name-item" itemprop="director" itemscope itemtype="http://schema.org/Person" data-id="557" data-pid="76" data-photo="y.jpg" data-job="Режиссер"><a href="https://rezka.ag/person/557-devid-boyd/" itemprop="url"><span itemprop="name">Дэвид Бойд</span></a></span></span> </div> </td> </tr>
<tr> <td class="l"><h2>Жанр</h2>:</td> <td><a href="https://rezka.ag/series/horror/"><span itemprop="genre">Ужасы</span></a>, <a href="https://rezka.ag/series/drama/"><span itemprop="genre">Драмы</span></a></td> </tr>
<tr> <td class="l"><h2>Возраст</h2>:</td> <td><span class="bold" style="color: #666;">18+</span> только для взрослых</td> </tr>
<tr> <td class="l"><h2>Время</h2>:</td> <td itemprop="duration">45 мин.</td> </tr>
<tr> <td class="l"><h2>Из серии</h2>:</td> <td> <a href="https://rezka.ag/collections/863-serialy-amc/">Сериалы AMC</a>, <a href="https://rezka.ag/collections/20-serialy-pro-zombi/">Сериалы про зомби</a> </td> </tr>
<tr> <td colspan="2"> <div class="persons-list-holder"> <span class="l inline"><h2>В ролях актеры</h2>: </span><span class="item"><span class="person-name-item" itemprop="actor" itemscope itemtype="http://schema.org/Person" data-id="1742" data-pid="76" data-photo="a.jpg" data-job="Актер"><a href="https://rezka.ag/person/1742-norman-ridus/" itemprop="url"><span itemprop="name">Норман Ридус</span></a></span>,</span> <span class="item"><span class="person-name-item" itemprop="actor" itemscope itemtype="http://schema.org/Person" data-id="1740" data-pid="76" data-photo="b.jpg" data-job="Актер"><a href="https://rezka.ag/person/1740-endryu-linkoln/" itemprop="url"><span itemprop="name">Эндрю Линкольн</span></a></span></span> <span class="item">и другие</span> </div> </td> </tr>
</table> </div> </div> </div>
<div class="b-post__description"> <div class="b-post__description_title"><h2>Про что сериал &laquo;Ходячие мертвецы&raquo;</h2>:</div> <div class="b-post__description_text"> Ввязавшись в перестрелку с преступниками, помощник шерифа Рик Граймс получает серьезное ранение и теряет сознание. </div> </div>
<div class="b-post__rating_wrapper" id="rating-layer-76"> <ul class="b-post__rating_layer"> <li class="b-post__rating_layer_current" style="width: 91.5%;">-</li> </ul> </div> <span id="rating-layer-num-76" class="num" itemprop="average">9.15</span><span itemprop="worst" style="display: none;">1</span> <span title="Количество голосов" class="votes">(<span id="rating-layer-votes-76" itemprop="votes">101897</span>)</span>
`;

describe('parseMovieInfo', () => {
  it('возвращает undefined, если на странице нет информации', () => {
    expect(parseMovieInfo('')).toBeUndefined();
    expect(parseMovieInfo('<html><body><div>Пусто</div></body></html>')).toBeUndefined();
  });

  it('парсит оригинальное название, статус и описание', () => {
    const info = parseMovieInfo(SERIES_HTML)!;
    expect(info.originalTitle).toBe('The Walking Dead');
    expect(info.status).toBe('Завершен (все серии)');
    expect(info.description).toBe(
      'Ввязавшись в перестрелку с преступниками, помощник шерифа Рик Граймс получает серьезное ранение и теряет сознание.',
    );
  });

  it('берёт постер из обложки, а не из og:image', () => {
    expect(parseMovieInfo(SERIES_HTML)!.poster).toBe(
      'https://static.hdrezka.ac/i/2021/8/15/v7592ffc0208ani41t17j.jpg',
    );
  });

  it('берёт постер из og:image, если обложки нет', () => {
    const html = `<meta property="og:image" content="//static.hdrezka.ac/i/poster.jpg" />
      <div class="b-post__origtitle">Title</div>`;
    expect(parseMovieInfo(html)!.poster).toBe('https://static.hdrezka.ac/i/poster.jpg');
  });

  it('парсит рейтинги IMDb, Кинопоиска и сайта', () => {
    expect(parseMovieInfo(SERIES_HTML)!.ratings).toEqual([
      { source: 'IMDb', value: '8.1', votes: '1 224 234' },
      { source: 'Кинопоиск', value: '8.03', votes: '665 140' },
      { source: 'HDrezka', value: '9.15', votes: '101 897' },
    ]);
  });

  it('не отдаёт IMDb число Кинопоиска, если у IMDb нет значения', () => {
    const html = `<table class="b-post__info"><tr><td class="l"><h2>Рейтинги</h2>:</td><td>
      <span class="b-post__info_rates imdb"><a>IMDb</a>: —</span>
      <span class="b-post__info_rates kp"><a>Кинопоиск</a>: <span class="bold">7.5</span> <i>(1 000)</i></span>
      </td></tr></table>`;
    expect(parseMovieInfo(html)!.ratings).toEqual([
      { source: 'Кинопоиск', value: '7.5', votes: '1 000' },
    ]);
  });

  it('парсит строки таблицы в порядке сайта, пропуская рейтинги, списки и подборки', () => {
    expect(parseMovieInfo(SERIES_HTML)!.fields).toEqual([
      { label: 'Слоган', value: '«Начало конца»' },
      { label: 'Дата выхода', value: '31 октября 2010 года' },
      { label: 'Страна', value: 'США' },
      {
        label: 'Режиссер',
        value: 'Грег Никотеро, Дэвид Бойд',
        persons: [
          {
            id: '1737',
            name: 'Грег Никотеро',
            url: 'https://rezka.ag/person/1737-greg-nikotero/',
            photo: expect.stringContaining('x.jpg'),
            job: 'Режиссер',
          },
          {
            id: '557',
            name: 'Дэвид Бойд',
            url: 'https://rezka.ag/person/557-devid-boyd/',
            photo: expect.stringContaining('y.jpg'),
            job: 'Режиссер',
          },
        ],
      },
      { label: 'Жанр', value: 'Ужасы, Драмы' },
      { label: 'Возраст', value: '18+ только для взрослых' },
      { label: 'Время', value: '45 мин.' },
      {
        label: 'В ролях',
        value: 'Норман Ридус, Эндрю Линкольн и другие',
        persons: [
          expect.objectContaining({ id: '1742', name: 'Норман Ридус', job: 'Актер' }),
          expect.objectContaining({ id: '1740', name: 'Эндрю Линкольн', job: 'Актер' }),
        ],
      },
    ]);
  });

  it('у фильма без статуса и оригинального названия оставляет их пустыми', () => {
    const html = `<table class="b-post__info">
      <tr><td class="l"><h2>Страна</h2>:</td><td>Россия</td></tr>
      <tr><td class="l"><h2>В переводе</h2>:</td><td>Оригинальный</td></tr>
      </table>`;
    const info = parseMovieInfo(html)!;
    expect(info.originalTitle).toBeUndefined();
    expect(info.status).toBeUndefined();
    expect(info.fields).toEqual([{ label: 'Страна', value: 'Россия' }]);
  });

  it('раскрывает HTML-сущности в описании', () => {
    const html = `<div class="b-post__description_text">Он&nbsp;&mdash; герой&#8230; &amp; не только<br/>Конец</div>`;
    expect(parseMovieInfo(html)!.description).toBe('Он — герой… & не только Конец');
  });
});
