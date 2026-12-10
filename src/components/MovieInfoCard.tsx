import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { MovieInfo, MovieInfoField } from '../services/rezkaService';
import type { PersonRef } from '../types/Person';
import { useTheme } from '../context/ThemeContext';

interface Props {
  info: MovieInfo;
  /** Нажатие на имя актёра или режиссёра; без него имена — обычный текст */
  onPersonPress?: (person: PersonRef) => void;
}

/**
 * Информация о тайтле: постер, рейтинги, описание и таблица (страна, жанр,
 * актёры…). Встраивается в прокручиваемую часть экрана под плеером, поэтому
 * не перекрывает видео и не останавливает его.
 */
export const MovieInfoCard: React.FC<Props> = ({ info, onPersonPress }) => {
  const theme = useTheme();
  const hasHeader =
    !!info.poster || !!info.originalTitle || !!info.status || info.ratings.length > 0;

  return (
    <View style={styles.card}>
      {hasHeader && (
        <View style={styles.header}>
          {info.poster ? (
            <Image source={{ uri: info.poster }} style={styles.poster} resizeMode="cover" />
          ) : null}
          <View style={styles.headerBody}>
            {info.originalTitle ? (
              <Text style={styles.originalTitle}>{info.originalTitle}</Text>
            ) : null}
            {info.status ? <Text style={styles.status}>{info.status}</Text> : null}
            {info.ratings.map((rating) => (
              <View key={rating.source} style={styles.ratingRow}>
                <Text style={styles.ratingSource}>{rating.source}</Text>
                <Text style={[styles.ratingValue, { color: theme.accent }]}>{rating.value}</Text>
                {rating.votes ? <Text style={styles.ratingVotes}>({rating.votes})</Text> : null}
              </View>
            ))}
          </View>
        </View>
      )}

      {info.description ? <Text style={styles.description}>{info.description}</Text> : null}

      {info.fields.map((field, index) => (
        <View key={`${index}-${field.label}`} style={styles.fieldRow}>
          <Text style={styles.fieldLabel}>{field.label}</Text>
          <FieldValue field={field} accent={theme.accent} onPersonPress={onPersonPress} />
        </View>
      ))}
    </View>
  );
};

/** Значение строки; имена людей — ссылками на их страницы */
const FieldValue: React.FC<{
  field: MovieInfoField;
  accent: string;
  onPersonPress?: (person: PersonRef) => void;
}> = ({ field, accent, onPersonPress }) => {
  if (!field.persons || !onPersonPress) {
    return <Text style={styles.fieldValue}>{field.value}</Text>;
  }
  // «…и другие» в конце строки — не человек, но подпись сохраняем
  const tail = field.value.match(/\s(и другие)\s*$/)?.[1];
  return (
    <Text style={styles.fieldValue}>
      {field.persons.map((person, index) => (
        <React.Fragment key={person.id}>
          {index > 0 ? ', ' : null}
          <Text
            style={[styles.personLink, { color: accent }]}
            onPress={() => onPersonPress(person)}
            accessibilityRole="link"
          >
            {person.name}
          </Text>
        </React.Fragment>
      ))}
      {tail ? ` ${tail}` : null}
    </Text>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: 20,
    padding: 12,
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3a3a3a',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
  },
  poster: {
    width: 96,
    height: 144,
    borderRadius: 6,
    backgroundColor: '#1e1e1e',
  },
  headerBody: {
    flex: 1,
    gap: 6,
  },
  originalTitle: {
    fontSize: 15,
    fontStyle: 'italic',
    color: '#ccc',
  },
  status: {
    fontSize: 13,
    color: '#888',
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  ratingSource: {
    fontSize: 13,
    color: '#aaa',
    minWidth: 72,
  },
  ratingValue: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  ratingVotes: {
    fontSize: 12,
    color: '#777',
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: '#ddd',
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 12,
  },
  fieldLabel: {
    width: 96,
    fontSize: 13,
    color: '#888',
  },
  fieldValue: {
    flex: 1,
    fontSize: 13,
    color: '#ddd',
    lineHeight: 20,
  },
  personLink: {
    textDecorationLine: 'underline',
  },
});
