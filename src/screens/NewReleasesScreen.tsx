import React, { useState, useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  LayoutChangeEvent,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { MovieGridCard } from '../components/MovieGridCard';
import { ListMembership, MovieListsDialog } from '../components/MovieListsDialog';
import { RezkaService } from '../services/rezkaService';
import { Movie } from '../types/Movie';
import {
  ContentFilter,
  ContentType,
  CONTENT_FILTERS,
  CONTENT_TYPES,
} from '../constants/categories';
import { BlacklistService } from '../services/blacklistService';
import { WatchedService } from '../services/watchedService';
import { movieKey } from '../services/movieListStore';
import { useTheme } from '../context/ThemeContext';

const H_PADDING = 8;
const GAP = 6;
/** Ширина боковой панели с фильтрами в горизонтальной ориентации */
const SIDEBAR_WIDTH = 184;
/** Постер 2:3 — высота карточки без подписи равна ширине × 1.5 */
const POSTER_RATIO = 1.5;
/** Подпись под постером (название в 2 строки, год/описание) и отступ до следующего ряда */
const CARD_INFO_HEIGHT = 64;
/** Сколько рядов карточек должно помещаться на экране в горизонтальной ориентации */
const LANDSCAPE_ROWS = 2;
const MIN_COLUMNS = 4;
const MAX_COLUMNS = 10;
/** Уже карточка нечитаема: на низком экране лучше неполный второй ряд, чем мелкие постеры */
const MIN_CARD_WIDTH = 72;

/**
 * Число колонок для горизонтальной ориентации: карточки такого размера,
 * чтобы по высоте помещалось LANDSCAPE_ROWS рядов целиком.
 */
function landscapeColumns(gridWidth: number, gridHeight: number): number {
  const maxCardWidth = (gridHeight / LANDSCAPE_ROWS - CARD_INFO_HEIGHT) / POSTER_RATIO;
  const space = gridWidth - H_PADDING * 2 + GAP;
  const columns = Math.min(
    Math.ceil(space / (maxCardWidth + GAP)),
    Math.floor(space / (MIN_CARD_WIDTH + GAP)),
  );
  return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, columns));
}

export const NewReleasesScreen: React.FC = () => {
  const tabBarHeight = useBottomTabBarHeight();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  // Размер области сетки: в горизонтальной ориентации слева от неё панель фильтров.
  // До первого замера — оценка по размеру окна.
  const [gridSize, setGridSize] = useState<{ width: number; height: number } | null>(null);
  const gridWidth = gridSize?.width ?? (isLandscape ? width - SIDEBAR_WIDTH : width);
  const gridHeight = gridSize?.height ?? height - tabBarHeight;
  const numColumns = isLandscape ? landscapeColumns(gridWidth, gridHeight) : 4;
  const [selectedFilter, setSelectedFilter] = useState<ContentFilter>(CONTENT_FILTERS[0]);
  const [selectedType, setSelectedType] = useState<ContentType>(CONTENT_TYPES[0]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blacklistIds, setBlacklistIds] = useState<Set<string>>(new Set());
  // Тайтл для диалога «Добавить в список» остаётся и после закрытия, пока диалог гаснет
  const [listsMovie, setListsMovie] = useState<Movie | null>(null);
  const [listsOpen, setListsOpen] = useState(false);

  const loadMovies = useCallback(
    async (
      basePath: string,
      filter: string,
      pageNum: number,
      append: boolean,
      ids: Set<string>,
    ) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }
      try {
        const results = await RezkaService.getNewReleases(basePath, filter, pageNum);
        const filtered = results.filter((m) => !ids.has(movieKey(m.id)));
        if (append) {
          setMovies((prev) => [...prev, ...filtered]);
        } else {
          setMovies(filtered);
        }
        setHasMore(results.length > 0);
      } catch {
        setError('Не удалось загрузить список. Проверьте подключение.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      BlacklistService.invalidateCache();
      WatchedService.invalidateCache();
      Promise.all([BlacklistService.getKeys(), WatchedService.getKeys()]).then(([bl, wl]) => {
        const ids = new Set([...bl, ...wl]);
        setBlacklistIds(ids);
        setPage(1);
        loadMovies(selectedType.basePath, selectedFilter.filter, 1, false, ids);
      });
    }, [selectedType, selectedFilter, loadMovies]),
  );

  const handleFilterSelect = (f: ContentFilter) => {
    if (f.filter === selectedFilter.filter) return;
    setSelectedFilter(f);
    setPage(1);
    setHasMore(true);
  };

  const handleTypeSelect = (t: ContentType) => {
    if (t.basePath === selectedType.basePath) return;
    setSelectedType(t);
    setPage(1);
    setHasMore(true);
  };

  const handleLoadMore = () => {
    if (loadingMore || !hasMore || loading) return;
    const nextPage = page + 1;
    setPage(nextPage);
    loadMovies(selectedType.basePath, selectedFilter.filter, nextPage, true, blacklistIds);
  };

  const handleHidden = (id: string) => {
    setBlacklistIds((prev) => new Set([...prev, movieKey(id)]));
    setMovies((prev) => prev.filter((m) => m.id !== id));
  };

  const openLists = useCallback((movie: Movie) => {
    setListsMovie(movie);
    setListsOpen(true);
  }, []);

  const handleGridLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setGridSize((prev) =>
      prev && prev.width === w && prev.height === h ? prev : { width: w, height: h },
    );
  };

  const handleListsClose = (membership: ListMembership | null) => {
    setListsOpen(false);
    // Просмотренное и чёрный список в новинках не показываются (см. загрузку выше)
    if (listsMovie && (membership?.watched || membership?.blacklist)) {
      handleHidden(listsMovie.id);
    }
  };

  /** Кнопка фильтра «Последние / Популярные / Сейчас смотрят» */
  const renderFilterButton = (item: ContentFilter, vertical: boolean) => {
    const active = item.filter === selectedFilter.filter;
    return (
      <TouchableOpacity
        key={item.filter}
        style={[
          styles.categoryButton,
          vertical && styles.sideButton,
          active && { backgroundColor: theme.accentStrong, borderColor: theme.accentStrong },
        ]}
        onPress={() => handleFilterSelect(item)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <Text
          style={[
            styles.categoryButtonText,
            active && [styles.categoryButtonTextActive, { color: theme.onAccent }],
          ]}
          numberOfLines={1}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  /** Кнопка типа контента «Все / Фильмы / Сериалы / …» */
  const renderTypeButton = (item: ContentType, vertical: boolean) => {
    const active = item.basePath === selectedType.basePath;
    return (
      <TouchableOpacity
        key={item.basePath}
        style={[
          styles.typeButton,
          vertical && styles.sideButton,
          active && { backgroundColor: theme.accentSurface, borderColor: theme.accentBorder },
        ]}
        onPress={() => handleTypeSelect(item)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <Text
          style={[
            styles.typeButtonText,
            active && [styles.typeButtonTextActive, { color: theme.accent }],
          ]}
          numberOfLines={1}
        >
          {item.label}
        </Text>
      </TouchableOpacity>
    );
  };

  const content = loading ? (
    <View style={styles.centerContainer}>
      <ActivityIndicator size="large" color={theme.accent} />
      <Text style={styles.loadingText}>Загрузка...</Text>
    </View>
  ) : error ? (
    <View style={styles.centerContainer}>
      <Text style={styles.errorText}>{error}</Text>
      <TouchableOpacity
        style={[styles.retryButton, { backgroundColor: theme.accentStrong }]}
        onPress={() => {
          setPage(1);
          loadMovies(selectedType.basePath, selectedFilter.filter, 1, false, blacklistIds);
        }}
      >
        <Text style={[styles.retryButtonText, { color: theme.onAccent }]}>Повторить</Text>
      </TouchableOpacity>
    </View>
  ) : (
    <FlatList
      data={movies}
      key={`grid-${numColumns}`}
      numColumns={numColumns}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <MovieGridCard
          movie={item}
          numColumns={numColumns}
          containerWidth={gridWidth}
          onLongPress={openLists}
        />
      )}
      columnWrapperStyle={styles.row}
      contentContainerStyle={[
        styles.grid,
        movies.length === 0 && styles.emptyGrid,
        { paddingBottom: tabBarHeight },
      ]}
      onEndReached={handleLoadMore}
      onEndReachedThreshold={0.3}
      ListFooterComponent={
        loadingMore ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator size="small" color={theme.accent} />
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.centerContainer}>
          <Text style={styles.emptyText}>Нет данных</Text>
        </View>
      }
    />
  );

  const listsDialog = listsMovie && (
    <MovieListsDialog visible={listsOpen} onClose={handleListsClose} movie={listsMovie} />
  );

  // Горизонтальная ориентация (телефон боком, TV): фильтры — колонкой слева,
  // чтобы вся высота экрана досталась сетке
  if (isLandscape) {
    return (
      <SafeAreaView style={[styles.container, styles.landscape]} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="light-content" />
        <ScrollView
          style={styles.sidebar}
          contentContainerStyle={styles.sidebarContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.sidebarTitle}>Новинки</Text>
          {CONTENT_FILTERS.map((item) => renderFilterButton(item, true))}
          <View style={styles.sidebarDivider} />
          {CONTENT_TYPES.map((item) => renderTypeButton(item, true))}
        </ScrollView>
        <View style={styles.gridArea} onLayout={handleGridLayout}>
          {content}
        </View>
        {listsDialog}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Новинки</Text>
      </View>

      {/* Фильтр по типу (Последние / Популярные / Смотрят) */}
      <View style={styles.categoriesContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        >
          {CONTENT_FILTERS.map((item) => renderFilterButton(item, false))}
        </ScrollView>
      </View>

      {/* Фильтр по контенту (Все / Фильмы / Сериалы / …) */}
      <View style={styles.typeContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        >
          {CONTENT_TYPES.map((item) => renderTypeButton(item, false))}
        </ScrollView>
      </View>

      <View style={styles.gridArea} onLayout={handleGridLayout}>
        {content}
      </View>
      {listsDialog}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  landscape: {
    flexDirection: 'row',
  },
  sidebar: {
    width: SIDEBAR_WIDTH,
    flexGrow: 0,
    backgroundColor: '#2a2a2a',
    borderRightWidth: 1,
    borderRightColor: '#3a3a3a',
  },
  sidebarContent: {
    padding: 12,
    gap: 8,
  },
  sidebarTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  sidebarDivider: {
    height: 1,
    backgroundColor: '#3a3a3a',
    marginVertical: 4,
  },
  sideButton: {
    alignSelf: 'stretch',
  },
  gridArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  categoriesContainer: {
    backgroundColor: '#2a2a2a',
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  typeContainer: {
    backgroundColor: '#242424',
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  categoriesList: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  categoryButton: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#333',
    borderWidth: 1,
    borderColor: '#444',
  },
  categoryButtonText: {
    fontSize: 14,
    color: '#aaa',
    fontWeight: '500',
  },
  categoryButtonTextActive: {
    fontWeight: '600',
  },
  typeButton: {
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#3a3a3a',
  },
  typeButtonText: {
    fontSize: 13,
    color: '#888',
    fontWeight: '500',
  },
  typeButtonTextActive: {
    fontWeight: '600',
  },
  grid: {
    paddingHorizontal: H_PADDING,
    paddingTop: GAP,
  },
  emptyGrid: {
    flex: 1,
  },
  row: {
    gap: GAP,
    marginBottom: 0,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#aaa',
  },
  errorText: {
    fontSize: 16,
    color: '#ff6b6b',
    textAlign: 'center',
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
  },
  retryButton: {
    paddingVertical: 10,
    paddingHorizontal: 28,
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
