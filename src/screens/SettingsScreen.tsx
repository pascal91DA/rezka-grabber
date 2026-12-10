import React, { useSyncExternalStore } from 'react';
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { ACCENT_PRESETS, useTheme } from '../context/ThemeContext';
import { contrastText } from '../utils/color';
import { setHidePremium, useHidePremium } from '../services/premiumSetting';
import {
  MIRRORS,
  getActiveMirror,
  getMirrorSetting,
  mirrorHost,
  setMirrorSetting,
  subscribeMirror,
} from '../services/mirrorService';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const APP_VERSION = Constants.expoConfig?.version ?? '—';

const MIRROR_OPTIONS = [
  { value: 'auto', label: 'Авто', hint: 'При недоступности переключаться на другое зеркало' },
  ...MIRRORS.map((m) => ({ value: m.url, label: m.label, hint: m.url })),
];

const NAV_ROWS = [
  {
    label: 'Чёрный список',
    hint: 'Скрытые из новинок и поиска фильмы и сериалы',
    screen: 'Blacklist',
  },
  {
    label: 'Просмотрено',
    hint: 'Отмеченные фильмы и сериалы; скрыты из новинок и поиска',
    screen: 'Watched',
  },
] as const;

/** Сколько цветов в одном ряду сетки акцентного цвета */
const SWATCH_COLUMNS = 5;

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const theme = useTheme();
  const mirrorSetting = useSyncExternalStore(subscribeMirror, getMirrorSetting);
  const activeMirror = useSyncExternalStore(subscribeMirror, getActiveMirror);
  const hidePremium = useHidePremium();

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Настройки</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Акцентный цвет */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Акцентный цвет</Text>
          <Text style={styles.sectionHint}>
            Цвет кнопок, иконок и выделений во всём приложении.
          </Text>
          <View style={[styles.card, styles.cardPadded, styles.swatches]}>
            {ACCENT_PRESETS.map((preset) => {
              const selected = preset.color === theme.accent;
              return (
                <View key={preset.color} style={styles.swatchCell}>
                  <TouchableOpacity
                    style={[
                      styles.swatch,
                      { backgroundColor: preset.color },
                      selected && styles.swatchSelected,
                    ]}
                    onPress={() => theme.setAccent(preset.color)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={preset.label}
                    activeOpacity={0.8}
                  >
                    {selected && (
                      <Ionicons name="checkmark" size={20} color={contrastText(preset.color)} />
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        {/* Зеркало */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Зеркало</Text>
          <Text style={styles.sectionHint}>
            Сайт, с которого загружаются поиск, новинки и видео. Сейчас используется{' '}
            {mirrorHost(activeMirror)}.
          </Text>
          <View style={styles.card}>
            {MIRROR_OPTIONS.map((option, index) => {
              const selected = option.value === mirrorSetting;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.row, index > 0 && styles.rowDivider]}
                  onPress={() => setMirrorSetting(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={22}
                    color={selected ? theme.accent : '#666'}
                  />
                  <View style={styles.rowText}>
                    <Text style={styles.rowLabel}>{option.label}</Text>
                    <Text style={styles.rowHint}>{option.hint}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Озвучки */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Озвучки</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.row}
              onPress={() => setHidePremium(!hidePremium)}
              accessibilityRole="switch"
              accessibilityState={{ checked: hidePremium }}
              activeOpacity={0.7}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowLabel}>Скрыть Premium-озвучки</Text>
                <Text style={styles.rowHint}>
                  Без подписки они играют только минутный промо-ролик. Если других озвучек нет,
                  Premium всё равно показываются
                </Text>
              </View>
              <Switch
                value={hidePremium}
                onValueChange={setHidePremium}
                trackColor={{ false: '#444', true: theme.accentStrong }}
                thumbColor={hidePremium ? '#fff' : '#888'}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Списки */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Списки</Text>
          <View style={styles.card}>
            {NAV_ROWS.map((row, index) => (
              <TouchableOpacity
                key={row.screen}
                style={[styles.row, index > 0 && styles.rowDivider]}
                onPress={() => navigation.navigate(row.screen as any)}
                activeOpacity={0.7}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Text style={styles.rowHint}>{row.hint}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#555" />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* О программе */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>О программе</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={[styles.rowLabel, styles.rowText]}>Версия</Text>
              <Text style={styles.rowValue}>{APP_VERSION}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a1a' },
  header: {
    backgroundColor: '#2a2a2a',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#3a3a3a',
  },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  scrollContent: { paddingBottom: 32 },

  // Секция: заголовок, подсказка и одна карточка с содержимым
  section: { paddingHorizontal: 16, marginTop: 24 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionHint: { fontSize: 13, color: '#666', lineHeight: 18, marginBottom: 10, marginLeft: 4 },
  card: {
    backgroundColor: '#222',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2e2e2e',
    overflow: 'hidden',
  },
  cardPadded: { padding: 12 },

  // Строка карточки
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#3a3a3a' },
  rowText: { flex: 1 },
  rowLabel: { fontSize: 15, color: '#fff', fontWeight: '500' },
  rowHint: { fontSize: 12, color: '#777', marginTop: 2 },
  rowValue: { fontSize: 15, color: '#888' },

  // Акцентный цвет: ровная сетка по SWATCH_COLUMNS в ряд
  swatches: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  swatchCell: { width: `${100 / SWATCH_COLUMNS}%`, alignItems: 'center' },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: { borderColor: '#fff' },
});
