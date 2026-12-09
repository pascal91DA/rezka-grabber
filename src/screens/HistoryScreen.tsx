import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HistoryService, HistoryEntry } from '../services/historyService';
import { WatchLaterItem, WatchLaterService } from '../services/watchLaterService';
import { movieKey } from '../services/movieListStore';
import { RootStackParamList } from '../types/navigation';
import { useTheme } from '../context/ThemeContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Main'>;

type Segment = 'history' | 'watchLater';
/** Последний открытый раздел — на время работы приложения, чтобы возвращаться туда же */
let lastSegment: Segment = 'history';

/** «Перевод · Сезон · Серия» из записи истории */
const entryDetails = (entry: HistoryEntry): string =>
  [entry.translationTitle, entry.seasonTitle, entry.episodeTitle].filter(Boolean).join(' · ');

const matchesQuery = (q: string, title: string, originalTitle?: string): boolean =>
  title.toLowerCase().includes(q) || !!originalTitle?.toLowerCase().includes(q);

/**
 * Время просмотра: «Сегодня, 14:32», «Вчера, 20:15», «12 мар, 18:00»,
 * для прошлых лет — «12.03.2025, 18:00»
 */
const formatWatchedAt = (timestamp?: number): string => {
  if (!timestamp || !Number.isFinite(timestamp)) return '';

  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return '';

  const time = date.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);

  if (daysAgo === 0) return `Сегодня, ${time}`;
  if (daysAgo === 1) return `Вчера, ${time}`;

  if (date.getFullYear() === now.getFullYear()) {
    const day = date.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'short',
    });
    return `${day}, ${time}`;
  }

  return `${date.toLocaleDateString('ru-RU')}, ${time}`;
};

export const HistoryScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const tabBarHeight = useBottomTabBarHeight();
  const theme = useTheme();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [watchLater, setWatchLater] = useState<WatchLaterItem[]>([]);
  const [segment, setSegment] = useState<Segment>(lastSegment);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [movies, later] = await Promise.all([
        HistoryService.getHistory(),
        WatchLaterService.getAll(),
      ]);
      setHistory(movies);
      setWatchLater(later);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    lastSegment = segment;
  }, [segment]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((e) => matchesQuery(q, e.movie.title, e.movie.originalTitle));
  }, [history, query]);

  const filteredWatchLater = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return watchLater;
    return watchLater.filter((item) => matchesQuery(q, item.title, item.originalTitle));
  }, [watchLater, query]);

  // Последняя запись истории по каждому тайтлу (история идёт от новых к старым):
  // фильм из «Позже», который уже начали смотреть, открывается с того же места
  const lastEntryByMovie = useMemo(() => {
    const map = new Map<string, HistoryEntry>();
    for (const entry of history) {
      const key = movieKey(entry.movie.id);
      if (!map.has(key)) map.set(key, entry);
    }
    return map;
  }, [history]);

  const handleMoviePress = (entry: HistoryEntry) => {
    navigation.navigate('Player', {
      movie: entry.movie,
      resume: {
        translationId: entry.translationId,
        seasonId: entry.seasonId,
        episodeId: entry.episodeId,
      },
    });
  };

  const handleWatchLaterPress = (item: WatchLaterItem) => {
    const entry = lastEntryByMovie.get(movieKey(item.id));
    navigation.navigate('Player', {
      movie: {
        id: item.id,
        title: item.title,
        url: item.url,
        poster: item.poster,
        originalTitle: item.originalTitle,
        year: item.year,
        rating: item.rating,
      },
      resume: entry
        ? {
            translationId: entry.translationId,
            seasonId: entry.seasonId,
            episodeId: entry.episodeId,
          }
        : undefined,
    });
  };

  const handleWatchLaterRemove = async (item: WatchLaterItem) => {
    await WatchLaterService.remove(item.id);
    setWatchLater((prev) => prev.filter((i) => i.id !== item.id));
  };

  const handleRemove = async (entry: HistoryEntry) => {
    const key = HistoryService.entryKey(entry);
    await HistoryService.removeFromHistory(key);
    setHistory((prev) => prev.filter((e) => HistoryService.entryKey(e) !== key));
  };

  const handleClearAll = () => {
    Alert.alert('Очистить историю', 'Удалить всю историю просмотров?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Очистить',
        style: 'destructive',
        onPress: async () => {
          await HistoryService.clearHistory();
          setHistory([]);
          setQuery('');
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: HistoryEntry }) => {
    const details = entryDetails(item);
    const watchedAt = formatWatchedAt(item.timestamp);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => handleMoviePress(item)}
        activeOpacity={0.7}
      >
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.movie.title}
          </Text>
          {item.movie.originalTitle && (
            <Text style={styles.cardOriginalTitle} numberOfLines={1}>
              {item.movie.originalTitle}
            </Text>
          )}
          <View style={styles.cardMeta}>
            {item.movie.year && <Text style={styles.cardYear}>{item.movie.year}</Text>}
            {item.movie.rating && <Text style={styles.cardRating}>★ {item.movie.rating}</Text>}
            {watchedAt !== '' && (
              <Text style={styles.cardTime} numberOfLines={1}>
                {watchedAt}
              </Text>
            )}
          </View>
          {details !== '' && (
            <Text style={[styles.cardDetails, { color: theme.accent }]} numberOfLines={1}>
              {details}
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.removeButton}
          onPress={() => handleRemove(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.removeButtonText}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const renderWatchLaterItem = ({ item }: { item: WatchLaterItem }) => {
    const entry = lastEntryByMovie.get(movieKey(item.id));
    const details = entry ? entryDetails(entry) : '';
    const addedAt = formatWatchedAt(item.addedAt);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => handleWatchLaterPress(item)}
        activeOpacity={0.7}
      >
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.title}
          </Text>
          {item.originalTitle && (
            <Text style={styles.cardOriginalTitle} numberOfLines={1}>
              {item.originalTitle}
            </Text>
          )}
          <View style={styles.cardMeta}>
            {item.year && <Text style={styles.cardYear}>{item.year}</Text>}
            {item.rating && <Text style={styles.cardRating}>★ {item.rating}</Text>}
            {addedAt !== '' && (
              <Text style={styles.cardTime} numberOfLines={1}>
                Добавлено: {addedAt}
              </Text>
            )}
          </View>
          {details !== '' && (
            <Text style={[styles.cardDetails, { color: theme.accent }]} numberOfLines={1}>
              Продолжить: {details}
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={styles.removeButton}
          onPress={() => handleWatchLaterRemove(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityLabel="Убрать из «Посмотреть позже»"
        >
          <Text style={styles.removeButtonText}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {segment === 'history' ? 'История просмотров' : 'Посмотреть позже'}
        </Text>
        {segment === 'history' && history.length > 0 ? (
          <TouchableOpacity
            style={styles.clearAllButton}
            onPress={handleClearAll}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityRole="button"
          >
            <Text style={styles.clearAllButtonText}>Очистить</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.clearAllButton} />
        )}
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.segments} accessibilityRole="tablist">
          {(
            [
              { id: 'history', label: 'История' },
              {
                id: 'watchLater',
                label: watchLater.length > 0 ? `Позже · ${watchLater.length}` : 'Позже',
              },
            ] as const
          ).map((s) => {
            const active = segment === s.id;
            return (
              <TouchableOpacity
                key={s.id}
                style={[styles.segment, active && { backgroundColor: theme.accentStrong }]}
                onPress={() => setSegment(s.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                activeOpacity={0.7}
              >
                <Text style={[styles.segmentText, active && { color: theme.onAccent }]}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={styles.searchInputWrapper}>
          <TextInput
            style={styles.searchInput}
            placeholder={segment === 'history' ? 'Поиск по истории...' : 'Поиск в списке...'}
            placeholderTextColor="#666"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity style={styles.clearButton} onPress={() => setQuery('')}>
              <Text style={styles.clearButtonText}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      ) : segment === 'watchLater' ? (
        <FlatList
          data={filteredWatchLater}
          keyExtractor={(item) => item.id}
          renderItem={renderWatchLaterItem}
          contentContainerStyle={[
            filteredWatchLater.length === 0 ? styles.emptyList : styles.list,
            { paddingBottom: tabBarHeight },
          ]}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.centerContainer}>
              {query.trim() ? (
                <Text style={styles.emptyText}>Ничего не найдено</Text>
              ) : (
                <>
                  <Text style={styles.emptyText}>Список пуст</Text>
                  <Text style={styles.emptySubText}>
                    Откройте фильм → меню ⋮ → «Добавить в список» → «Посмотреть позже»
                  </Text>
                </>
              )}
            </View>
          }
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => HistoryService.entryKey(item)}
          renderItem={renderItem}
          contentContainerStyle={[
            filtered.length === 0 ? styles.emptyList : styles.list,
            { paddingBottom: tabBarHeight },
          ]}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.centerContainer}>
              {query.trim() ? (
                <Text style={styles.emptyText}>Ничего не найдено</Text>
              ) : (
                <>
                  <Text style={styles.emptyText}>История просмотров пуста</Text>
                  <Text style={styles.emptySubText}>
                    Здесь появятся фильмы, которые вы смотрели
                  </Text>
                </>
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  clearAllButton: {
    alignItems: 'flex-end',
    paddingVertical: 4,
    paddingLeft: 12,
  },
  clearAllButtonText: {
    fontSize: 15,
    color: '#ff6b6b',
  },
  searchContainer: {
    padding: 12,
    gap: 10,
    backgroundColor: '#2a2a2a',
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  segments: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 10,
    backgroundColor: '#1f1f1f',
    borderWidth: 1,
    borderColor: '#3a3a3a',
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#aaa',
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  searchInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#444',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingRight: 40,
    fontSize: 15,
    backgroundColor: '#333',
    color: '#ffffff',
  },
  clearButton: {
    position: 'absolute',
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#555',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearButtonText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  list: {
    paddingVertical: 8,
  },
  emptyList: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 18,
    color: '#888',
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubText: {
    fontSize: 14,
    color: '#555',
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    marginHorizontal: 16,
    marginVertical: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: '#3a3a3a',
  },
  cardInfo: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 3,
  },
  cardOriginalTitle: {
    fontSize: 12,
    color: '#aaa',
    fontStyle: 'italic',
    marginBottom: 4,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  cardYear: {
    fontSize: 12,
    color: '#888',
    marginRight: 8,
  },
  cardRating: {
    fontSize: 12,
    color: '#ffa500',
    fontWeight: '600',
    marginRight: 8,
  },
  cardTime: {
    fontSize: 12,
    color: '#777',
  },
  cardDetails: {
    fontSize: 12,
    marginTop: 5,
  },
  removeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#3a3a3a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: {
    fontSize: 13,
    color: '#888',
    fontWeight: 'bold',
  },
});
