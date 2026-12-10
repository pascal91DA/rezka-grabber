import { visibleTranslations } from '../services/premiumSetting';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const LIST = [
  { id: '1', premium: true },
  { id: '2' },
  { id: '3', premium: true },
  { id: '4', premium: false },
];
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe('visibleTranslations', () => {
  it('без настройки показывает все озвучки', () => {
    expect(ids(visibleTranslations(LIST, false))).toEqual(['1', '2', '3', '4']);
  });

  it('скрывает Premium, сохраняя порядок', () => {
    expect(ids(visibleTranslations(LIST, true))).toEqual(['2', '4']);
  });

  it('оставляет выбранную Premium-озвучку', () => {
    expect(ids(visibleTranslations(LIST, true, '3'))).toEqual(['2', '3', '4']);
  });

  it('если бесплатных нет, показывает все', () => {
    const onlyPremium = [
      { id: '1', premium: true },
      { id: '2', premium: true },
    ];
    expect(ids(visibleTranslations(onlyPremium, true))).toEqual(['1', '2']);
  });
});
