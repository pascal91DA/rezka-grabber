import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MovieGridCard } from '../components/MovieGridCard';
import { MovieListsDialog } from '../components/MovieListsDialog';
import { RezkaService } from '../services/rezkaService';
import { useTheme } from '../context/ThemeContext';
import { Movie } from '../types/Movie';
import { PersonPage } from '../types/Person';
import { RootStackParamList } from '../types/navigation';

/** Отступы сетки — те же, что заложены в ширину карточки MovieGridCard */
const H_PADDING = 8;
const GAP = 6;

/**
 * Страница человека (актёра, режиссёра): фото, даты и все тайтлы с его участием.
 * Если у человека несколько карьер («Актер», «Режиссер»…), между ними переключаются вкладками.
 */
export const PersonScreen: React.FC = () => {
  const { person } = useRoute<RouteProp<RootStackParamList, 'Person'>>().params;
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const numColumns = width > height ? 8 : 4;

  const [page, setPage] = useState<PersonPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [careerIndex, setCareerIndex] = useState(0);
  // Тайтл для диалога «Добавить в список» остаётся и после закрытия, пока диалог гаснет
  const [listsMovie, setListsMovie] = useState<Movie | null>(null);
  const [listsOpen, setListsOpen] = useState(false);

  // Увеличивается по «Повторить» — перезапускает загрузку
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    RezkaService.getPerson(person.url)
      .then((result) => {
        if (!cancelled) setPage(result);
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось загрузить страницу. Проверьте подключение.');
      });
    return () => {
      cancelled = true;
    };
  }, [person.url, attempt]);

  const retry = () => {
    setError(null);
    setPage(null);
    setAttempt((n) => n + 1);
  };

  const openLists = useCallback((movie: Movie) => {
    setListsMovie(movie);
    setListsOpen(true);
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          style={[styles.retryButton, { backgroundColor: theme.accentStrong }]}
          onPress={retry}
        >
          <Text style={[styles.retryButtonText, { color: theme.onAccent }]}>Повторить</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!page) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  const career = page.careers[Math.min(careerIndex, page.careers.length - 1)];
  const photo = page.photo ?? person.photo;

  const header = (
    <View style={styles.header}>
      <View style={styles.profile}>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" /> : null}
        <View style={styles.profileBody}>
          <Text style={styles.name}>{page.name}</Text>
          {page.originalName ? <Text style={styles.originalName}>{page.originalName}</Text> : null}
          {page.info.map((row) => (
            <View key={row.label} style={styles.infoRow}>
              <Text style={styles.infoLabel}>{row.label}</Text>
              <Text style={styles.infoValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </View>

      {page.careers.length > 1 && (
        <View style={styles.careers}>
          {page.careers.map((item, index) => {
            const active = item === career;
            return (
              <TouchableOpacity
                key={item.title}
                style={[
                  styles.careerChip,
                  active && {
                    backgroundColor: theme.accentStrong,
                    borderColor: theme.accentStrong,
                  },
                ]}
                onPress={() => setCareerIndex(index)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    styles.careerChipText,
                    active && { color: theme.onAccent, fontWeight: '600' },
                  ]}
                >
                  {item.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {career ? (
        <Text style={styles.stats}>
          {page.careers.length > 1 ? '' : `${career.title} · `}
          {career.stats ?? `${career.movies.length} в базе`}
        </Text>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>
      <FlatList
        data={career?.movies ?? []}
        key={`grid-${numColumns}`}
        numColumns={numColumns}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MovieGridCard movie={item} numColumns={numColumns} onLongPress={openLists} />
        )}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={styles.emptyText}>Тайтлов не найдено</Text>}
      />

      {listsMovie && (
        <MovieListsDialog
          visible={listsOpen}
          onClose={() => setListsOpen(false)}
          movie={listsMovie}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#1a1a1a',
  },
  errorText: { fontSize: 16, color: '#ff6b6b', textAlign: 'center', marginBottom: 16 },
  retryButton: { paddingVertical: 10, paddingHorizontal: 28, borderRadius: 8 },
  retryButtonText: { fontSize: 15, fontWeight: '600' },
  grid: { paddingHorizontal: H_PADDING, paddingBottom: 16 },
  row: { gap: GAP },
  header: { paddingTop: 12, paddingBottom: 8, gap: 12 },
  profile: { flexDirection: 'row', gap: 12 },
  photo: { width: 96, height: 144, borderRadius: 6, backgroundColor: '#2a2a2a' },
  profileBody: { flex: 1, gap: 4 },
  name: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  originalName: { fontSize: 14, fontStyle: 'italic', color: '#aaa', marginBottom: 4 },
  infoRow: { flexDirection: 'row', gap: 8 },
  infoLabel: { width: 104, fontSize: 13, color: '#888' },
  infoValue: { flex: 1, fontSize: 13, color: '#ddd' },
  careers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  careerChip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#333',
    borderWidth: 1,
    borderColor: '#444',
  },
  careerChipText: { fontSize: 14, color: '#aaa', fontWeight: '500' },
  stats: { fontSize: 13, color: '#888' },
  emptyText: { fontSize: 15, color: '#666', textAlign: 'center', marginTop: 32 },
});
