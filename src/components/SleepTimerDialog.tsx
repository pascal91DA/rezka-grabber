import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTimer, formatTime, TIMER_PRESETS } from '../context/TimerContext';
import { useTheme } from '../context/ThemeContext';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Диалог таймера сна: поставить таймер на одно из предустановленных значений или отменить. */
export const SleepTimerDialog: React.FC<Props> = ({ visible, onClose }) => {
  const { timeLeft, setTimer, cancelTimer } = useTimer();
  const theme = useTheme();
  const active = timeLeft !== null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity style={styles.dialog} activeOpacity={1}>
          <Text style={styles.title}>Таймер сна</Text>

          {active ? (
            <>
              <View style={styles.activeRow}>
                <Text style={[styles.activeCountdown, { color: theme.accent }]}>
                  {formatTime(timeLeft)}
                </Text>
                <Text style={styles.activeLabel}>до закрытия приложения</Text>
              </View>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  cancelTimer();
                  onClose();
                }}
              >
                <Text style={styles.cancelBtnText}>Отменить таймер</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.hint}>
                Приложение автоматически закроется по истечении времени.
              </Text>
              <View style={styles.presets}>
                {TIMER_PRESETS.map((p) => (
                  <TouchableOpacity
                    key={p.seconds}
                    style={styles.presetBtn}
                    onPress={() => {
                      setTimer(p.seconds);
                      onClose();
                    }}
                  >
                    <Text style={styles.presetBtnText}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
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
  title: { fontSize: 18, fontWeight: '700', color: '#fff', marginBottom: 12 },
  hint: { fontSize: 13, color: '#888', marginBottom: 16, lineHeight: 18 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  presetBtn: {
    backgroundColor: '#1a1a1a',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  presetBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  activeRow: { alignItems: 'center', marginBottom: 20 },
  activeCountdown: { fontSize: 40, fontWeight: '700', letterSpacing: 1 },
  activeLabel: { fontSize: 13, color: '#666', marginTop: 4 },
  cancelBtn: {
    backgroundColor: '#3a1a1a',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#5a2a2a',
  },
  cancelBtnText: { color: '#ff6b6b', fontSize: 14, fontWeight: '600' },
});
