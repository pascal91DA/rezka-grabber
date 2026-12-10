import { parsePersonPage, parsePersons } from '../services/rezkaService';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** Карточка тайтла на странице человека: рейтинг в скобках, тип — только в классе */
function item(
  id: string,
  path: string,
  title: string,
  misc: string,
  rating: string,
  hidden = false,
) {
  const cls = path.split('/')[0];
  return `<div class="b-content__inline_item${hidden ? ' is_hidden' : ''}" data-id="${id}" data-url="https://rezka.ag/${path}"> <div class="b-content__inline_item-cover"> <a href="https://rezka.ag/${path}"> <img src="https://static.hdrezka.ac/i/${id}.jpg" height="140" width="92" alt="Смотреть" /> <span class="cat ${cls}"><i class="entity"> <i class="b-category-bestrating rating-green-string">(${rating})</i></i><i class="icon"></i></span> <i class="i-sprt play"></i> </a> <i class="trailer show-trailer" data-id="${id}" data-full="1"><b>Трейлер</b></i> </div> <div class="b-content__inline_item-link"> <a href="https://rezka.ag/${path}">${title}</a> <div class="misc">${misc}</div> </div></div>`;
}

// Фрагмент реальной страницы rezka.ag («Ли Пейс»), список тайтлов сокращён
const PERSON_HTML = `
<div class="b-post b-person" itemscope itemtype="http://schema.org/Person"> <div class="b-content__columns pdt clearfix"> <div class="b-content__main">
<div class="b-post__title"> <h1><span class="t1" itemprop="name">Ли Пейс</span> <span class="t2" itemprop="alternativeHeadline">Lee Pace</span></h1> </div>
<div class="b-post__infotable clearfix"> <div class="b-post__infotable_left"> <div class="b-sidecover"> <a href="https://static.hdrezka.ac/i/big.jpg" target="_blank" data-imagelightbox="cover"> <img itemprop="image" src="https://static.hdrezka.ac/i/small.jpg" alt="Ли Пейс" /> </a> </div> </div>
<div class="b-post__infotable_right"> <div class="b-post__infotable_right_inner"> <table class="b-post__info">
<tr> <td class="l"><h2>Карьера</h2>:</td> <td> <a href="#akter"><span itemprop="jobTitle">актер</span></a> </td> </tr>
<tr> <td class="l"><h2>Дата рождения</h2>:</td> <td> <time datetime="1979-03-25" itemprop="birthDate">25 марта, 1979</time> (47 лет) </td> </tr>
<tr> <td class="l"><h2>Место рождения</h2>:</td> <td> Чикаша, Оклахома, США </td> </tr>
</table> </div> </div> </div>
<div class="b-person__career"> <h2 id="akter">Актер</h2> <span class="b-person__career_stats">В базе 20 фильмов и 4 сериала</span> <div class="b-sidelist">
${item('1175', 'films/fantasy/1175-hobbit-pustosh-smauga-2013-latest.html', 'Хоббит: Пустошь Смауга', '2013, Новая Зеландия, Фэнтези', '8.04')}
${item('41482', 'series/fiction/41482-osnovanie-2021-latest.html', 'Основание', '2021 - ..., Ирландия, Фантастика', '7.14', true)}
</div> <span class="b-person__career_more"><span>Показать все</span></span></div>
<div class="b-person__career"> <h2 id="rezhisser">Режиссер</h2> <div class="b-sidelist">
${item('5894', 'films/adventures/5894-zapredele-2006.html', 'Запределье', '2006, США, Приключения', '7.66', true)}
</div></div>
</div> </div> </div>`;

describe('parsePersonPage', () => {
  const page = parsePersonPage(PERSON_HTML)!;

  it('парсит имя, оригинальное имя и фото', () => {
    expect(page.name).toBe('Ли Пейс');
    expect(page.originalName).toBe('Lee Pace');
    expect(page.photo).toBe('https://static.hdrezka.ac/i/small.jpg');
  });

  it('берёт строки таблицы без «Карьеры» — она показана вкладками', () => {
    expect(page.info).toEqual([
      { label: 'Дата рождения', value: '25 марта, 1979 (47 лет)' },
      { label: 'Место рождения', value: 'Чикаша, Оклахома, США' },
    ]);
  });

  it('разбивает тайтлы по карьерам, включая скрытые под «Показать все»', () => {
    expect(page.careers.map((c) => [c.title, c.movies.map((m) => m.title)])).toEqual([
      ['Актер', ['Хоббит: Пустошь Смауга', 'Основание']],
      ['Режиссер', ['Запределье']],
    ]);
    expect(page.careers[0].stats).toBe('В базе 20 фильмов и 4 сериала');
  });

  it('берёт рейтинг из скобок и тип тайтла из класса значка', () => {
    const [hobbit, foundation] = page.careers[0].movies;
    expect(hobbit).toMatchObject({
      id: '1175-hobbit-pustosh-smauga-2013-latest.html',
      rating: '8.04',
      contentType: 'Фильм',
      year: '2013',
      poster: 'https://static.hdrezka.ac/i/1175.jpg',
    });
    expect(foundation).toMatchObject({ rating: '7.14', contentType: 'Сериал' });
  });

  it('без имени на странице возвращает undefined', () => {
    expect(parsePersonPage('<html><body>Нет такой страницы</body></html>')).toBeUndefined();
  });
});

describe('parsePersons', () => {
  it('пропускает фото "null" и берёт id из data-id', () => {
    const html = `<span class="person-name-item" itemprop="actor" data-id="15798" data-pid="41482" data-photo="null" data-job="Актер"><a href="https://rezka.ag/person/15798-li-peys/" itemprop="url"><span itemprop="name">Ли Пейс</span></a></span>`;
    expect(parsePersons(html)).toEqual([
      {
        id: '15798',
        name: 'Ли Пейс',
        url: 'https://rezka.ag/person/15798-li-peys/',
        photo: undefined,
        job: 'Актер',
      },
    ]);
  });
});
