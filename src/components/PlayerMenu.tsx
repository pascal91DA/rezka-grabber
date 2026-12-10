import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatTime, useTimer } from '../context/TimerContext';
import { useTheme } from '../context/ThemeContext';
import { SleepTimerDialog } from './SleepTimerDialog';
import { MovieListsDialog } from './MovieListsDialog';
import { setHidePremium, useHidePremium } from '../services/premiumSetting';
import { Movie } from '../types/Movie';

/**
 * Ширина меню при обычном масштабе шрифта. На Android нативный Switch шире, чем в web,
 * поэтому при меньшей ширине «Автовоспроизведение» не помещается и рвётся посреди слова.
 */
const MENU_WIDTH = 304;
/** Отступ меню от правого края экрана; столько же оставляем слева, когда меню упирается в ширину экрана */
const MENU_EDGE_GAP = 8;

interface AutoPlayOption {
  value: boolean;
  onChange: (value: boolean) => void;
  /** Подсказка под пунктом, например «Следующая: Серия 2» */
  hint?: string;
}

interface Props {
  /** Пункт «Автовоспроизведение»; не передаётся для фильмов */
  autoPlay?: AutoPlayOption;
  /** Открытый тайтл: для пункта «Добавить в список» */
  movie?: Movie;
}

/**
 * Кнопка «⋮» для шапки экрана фильма и её контекстное меню
 * (автовоспроизведение, таймер сна, добавление в списки). Пока таймер идёт, рядом с кнопкой
 * виден обратный отсчёт.
 */
export const PlayerMenu: React.FC<Props> = ({ autoPlay, movie }) => {
  const { timeLeft } = useTimer();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  // При крупном системном шрифте подписи длиннее: расширяем меню, но не шире экрана
  const menuWidth = Math.min(MENU_WIDTH * Math.max(fontScale, 1), windowWidth - MENU_EDGE_GAP * 2);
  const [menuOpen, setMenuOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const hidePremium = useHidePremium();
  const timerActive = timeLeft !== null;

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setMenuOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Меню"
        hitSlop={8}
      >
        {timerActive && (
          <View style={styles.timerBadge}>
            <Ionicons name="moon" size={14} color={theme.accent} />
            <Text style={[styles.timerBadgeText, { color: theme.accent }]}>
              {formatTime(timeLeft)}
            </Text>
          </View>
        )}
        <Ionicons name="ellipsis-vertical" size={22} color="#fff" />
      </TouchableOpacity>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeMenu}
      >
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={closeMenu}>
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.menu, { top: insets.top + 8, width: menuWidth }]}
          >
            {autoPlay && (
              <TouchableOpacity
                style={styles.item}
                onPress={() => autoPlay.onChange(!autoPlay.value)}
                accessibilityRole="switch"
                accessibilityState={{ checked: autoPlay.value }}
                activeOpacity={0.7}
              >
                <Ionicons name="play-forward-outline" size={20} color="#bbb" />
                <View style={styles.itemText}>
                  <Text style={styles.itemLabel}>Автовоспроизведение</Text>
                  {autoPlay.value && autoPlay.hint ? (
                    <Text style={styles.itemHint} numberOfLines={1}>
                      {autoPlay.hint}
                    </Text>
                  ) : null}
                </View>
                <Switch
                  value={autoPlay.value}
                  onValueChange={autoPlay.onChange}
                  trackColor={{ false: '#444', true: theme.accentStrong }}
                  thumbColor={autoPlay.value ? '#fff' : '#888'}
                />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.item, autoPlay && styles.itemDivider]}
              onPress={() => setHidePremium(!hidePremium)}
              accessibilityRole="switch"
              accessibilityState={{ checked: hidePremium }}
              activeOpacity={0.7}
            >
              <Ionicons name="star-outline" size={20} color="#bbb" />
              <View style={styles.itemText}>
                <Text style={styles.itemLabel}>Скрыть Premium</Text>
                <Text style={styles.itemHint}>Озвучки по подписке</Text>
              </View>
              <Switch
                value={hidePremium}
                onValueChange={setHidePremium}
                trackColor={{ false: '#444', true: theme.accentStrong }}
                thumbColor={hidePremium ? '#fff' : '#888'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.item, styles.itemDivider]}
              onPress={() => {
                closeMenu();
                setTimerOpen(true);
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="moon-outline" size={20} color="#bbb" />
              <View style={styles.itemText}>
                <Text style={styles.itemLabel}>Таймер сна</Text>
              </View>
              <Text style={[styles.itemValue, timerActive && { color: theme.accent }]}>
                {timerActive ? formatTime(timeLeft) : 'Выкл'}
              </Text>
            </TouchableOpacity>

            {movie && (
              <TouchableOpacity
                style={[styles.item, styles.itemDivider]}
                onPress={() => {
                  closeMenu();
                  setListsOpen(true);
                }}
                accessibilityRole="button"
                activeOpacity={0.7}
              >
                <Ionicons name="list-outline" size={20} color="#bbb" />
                <View style={styles.itemText}>
                  <Text style={styles.itemLabel}>Добавить в список</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#666" />
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <SleepTimerDialog visible={timerOpen} onClose={() => setTimerOpen(false)} />
      {movie && (
        <MovieListsDialog visible={listsOpen} onClose={() => setListsOpen(false)} movie={movie} />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  timerBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerBadgeText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  menu: {
    position: 'absolute',
    right: MENU_EDGE_GAP,
    backgroundColor: '#2a2a2a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3a3a3a',
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  itemDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  itemText: { flex: 1 },
  itemLabel: { fontSize: 15, color: '#fff' },
  itemHint: { fontSize: 12, color: '#888', marginTop: 2 },
  itemValue: { fontSize: 14, color: '#888', fontVariant: ['tabular-nums'] },
});
