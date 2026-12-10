import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { Movie } from '../types/Movie';
import { MovieListStore } from '../services/movieListStore';
import { WatchLaterService } from '../services/watchLaterService';
import { WatchedService } from '../services/watchedService';
import { BlacklistService } from '../services/blacklistService';

export type ListId = 'watchLater' | 'watched' | 'blacklist';

/** Списки, в которые можно добавить тайтл. Новый список — новая строка здесь. */
const MOVIE_LISTS: {
  id: ListId;
  label: string;
  hint?: string;
  icon: keyof typeof Ionicons.glyphMap;
  store: MovieListStore<{ id: string }>;
}[] = [
  {
    id: 'watchLater',
    label: 'Посмотреть позже',
    hint: 'Список — на вкладке «История»',
    icon: 'bookmark-outline',
    store: WatchLaterService,
  },
  {
    id: 'watched',
    label: 'Просмотрено',
    hint: 'Скрывается из новинок и поиска',
    icon: 'checkmark-circle-outline',
    store: WatchedService,
  },
  {
    id: 'blacklist',
    label: 'Чёрный список',
    hint: 'Скрывается из новинок и поиска',
    icon: 'ban-outline',
    store: BlacklistService,
  },
];

/** В каких списках тайтл: true — в списке */
export type ListMembership = Record<ListId, boolean>;

interface Props {
  visible: boolean;
  /**
   * Закрытие диалога. membership — отметки на момент закрытия
   * (null, если они ещё не успели прочитаться)
   */
  onClose: (membership: ListMembership | null) => void;
  movie: Movie;
}

/**
 * Диалог «Добавить в список»: отметить тайтл в нескольких списках сразу.
 * Каждая отметка сохраняется сразу, повторное нажатие убирает тайтл из списка.
 */
export const MovieListsDialog: React.FC<Props> = ({ visible, onClose, movie }) => {
  const theme = useTheme();
  // null — ещё не прочитано; читается при каждом открытии: списки могли поменять на других экранах
  const [membership, setMembership] = useState<ListMembership | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    Promise.all(MOVIE_LISTS.map((list) => list.store.has(movie.id)))
      .then((flags) => {
        if (cancelled) return;
        setMembership(
          Object.fromEntries(MOVIE_LISTS.map((list, i) => [list.id, flags[i]])) as ListMembership,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [visible, movie.id]);

  const close = () => {
    onClose(membership);
    setMembership(null);
  };

  const toggle = (list: (typeof MOVIE_LISTS)[number]) => {
    if (!membership) return;
    const inList = membership[list.id];
    setMembership((prev) => (prev ? { ...prev, [list.id]: !inList } : prev));
    (inList ? list.store.remove(movie.id) : list.store.add(movie)).catch(() => {
      // Не сохранилось — возвращаем отметку как было
      setMembership((prev) => (prev ? { ...prev, [list.id]: inList } : prev));
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={close}>
        <TouchableOpacity style={styles.dialog} activeOpacity={1}>
          <Text style={styles.title}>Добавить в список</Text>
          <Text style={styles.movieTitle} numberOfLines={2}>
            {movie.title}
          </Text>

          <View style={styles.lists}>
            {MOVIE_LISTS.map((list, index) => {
              const inList = membership?.[list.id] ?? false;
              return (
                <TouchableOpacity
                  key={list.id}
                  style={[styles.row, index > 0 && styles.rowDivider]}
                  onPress={() => toggle(list)}
                  disabled={!membership}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: inList, disabled: !membership }}
                  activeOpacity={0.7}
                >
                  <Ionicons name={list.icon} size={20} color={inList ? theme.accent : '#bbb'} />
                  <View style={styles.rowText}>
                    <Text style={styles.rowLabel}>{list.label}</Text>
                    {list.hint ? <Text style={styles.rowHint}>{list.hint}</Text> : null}
                  </View>
                  <Ionicons
                    name={inList ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={inList ? theme.accent : membership ? '#666' : '#3a3a3a'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: theme.accentStrong }]}
            onPress={close}
          >
            <Text style={[styles.doneBtnText, { color: theme.onAccent }]}>Готово</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  dialog: {
    backgroundColor: '#2a2a2a',
    borderRadius: 14,
    padding: 24,
    width: '100%',
    maxWidth: 360,
  },
  title: { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 4 },
  movieTitle: { fontSize: 13, color: '#888', marginBottom: 16, lineHeight: 18 },
  lists: {
    backgroundColor: '#1f1f1f',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#3a3a3a',
    overflow: 'hidden',
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  rowText: { flex: 1 },
  rowLabel: { fontSize: 15, color: '#fff' },
  rowHint: { fontSize: 12, color: '#888', marginTop: 2 },
  doneBtn: { borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  doneBtnText: { fontSize: 15, fontWeight: '600' },
});
