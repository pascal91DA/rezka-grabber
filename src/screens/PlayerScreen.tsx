import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Video, { OnProgressData, VideoRef, ViewType } from 'react-native-video';
import { parseVtt, getCurrentCue } from '../utils/vttParser';
import { Movie } from '../types/Movie';
import { ResumeParams, RootStackParamList } from '../types/navigation';
import {
  Episode,
  FranchisePart,
  MovieData,
  RezkaService,
  Season,
  Translation,
} from '../services/rezkaService';
import { HistoryService } from '../services/historyService';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as NavigationBar from 'expo-navigation-bar';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SubtitleTrack } from '../types/Stream';
import { DownloadService } from '../services/downloadService';
import { WebView } from 'react-native-webview';
import { PlayerMenu } from '../components/PlayerMenu';
import { MovieInfoCard } from '../components/MovieInfoCard';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useHidePremium, visibleTranslations } from '../services/premiumSetting';

/** Первая бесплатная озвучка: премиум без подписки отдаёт только минутный промо-ролик. */
function pickDefaultTranslation(translations: Translation[]): Translation {
  return translations.find((t) => !t.premium) ?? translations[0];
}

function isSubtitleTranslation(translationTitle: string | undefined): boolean {
  return !!translationTitle?.toLowerCase().includes('субтитр');
}

function resolveSubtitleIndex(
  tracks: SubtitleTrack[],
  savedTitle: string | null,
  translationTitle: string | undefined,
): number | null {
  if (tracks.length === 0) return null;
  if (isSubtitleTranslation(translationTitle)) return 0;
  return restoreSubtitleIndex(tracks, savedTitle);
}

function restoreSubtitleIndex(tracks: SubtitleTrack[], savedTitle: string | null): number | null {
  if (!savedTitle || tracks.length === 0) return null;
  const idx = tracks.findIndex((s) => s.title === savedTitle);
  return idx >= 0 ? idx : null;
}

interface PlayerScreenProps {
  route: {
    params: {
      movie: Movie;
      resume?: ResumeParams;
    };
  };
}

export const PlayerScreen: React.FC<PlayerScreenProps> = ({ route }) => {
  const { movie, resume } = route.params;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isLandscape = width > height;
  const [loading, setLoading] = useState(true);
  const [movieData, setMovieData] = useState<MovieData | null>(null);
  const [selectedTranslation, setSelectedTranslation] = useState<Translation | null>(null);
  const hidePremium = useHidePremium();
  const [showTranslatorStats, setShowTranslatorStats] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoQuality, setVideoQuality] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState<string>('');
  const [autoPlay, setAutoPlay] = useState(true);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [selectedSubtitleIndex, setSelectedSubtitleIndex] = useState<number | null>(null);
  const lastSubtitleTitle = useRef<string | null>(null);

  // Список частей франшизы по умолчанию свёрнут — он бывает длинным
  const [franchiseExpanded, setFranchiseExpanded] = useState(false);
  // Информация о тайтле раскрывается под названием, в прокручиваемой части —
  // видео над ней продолжает играть
  const [infoExpanded, setInfoExpanded] = useState(false);

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [partialSegments, setPartialSegments] = useState(0);
  const cancelDownloadRef = useRef<(() => void) | null>(null);
  // URL внешнего iframe-плеера, который нужно разрешить через WebView
  const [externalIframeUrl, setExternalIframeUrl] = useState<string | null>(null);

  const videoRef = useRef<VideoRef>(null);
  const vttCuesRef = useRef<ReturnType<typeof parseVtt>>([]);
  const currentTimeRef = useRef(0);
  // Реплика хранится вместе с дорожкой, к которой относится: при переключении
  // дорожки прошлая реплика перестаёт подходить и исчезает без сброса в эффекте.
  const [subtitleCue, setSubtitleCue] = useState<{
    trackIndex: number | null;
    text: string | null;
  }>({ trackIndex: null, text: null });
  const subtitleText = subtitleCue.trackIndex === selectedSubtitleIndex ? subtitleCue.text : null;
  // Флаг перехвата нативного fullscreen
  const interceptingNativeFullscreen = useRef(false);
  // Ref для отслеживания, что мы уже обрабатываем переход к следующей серии
  const isLoadingNextEpisode = useRef(false);
  // Предзагруженный URL следующей серии
  const preloadedNextEpisode = useRef<{
    episode: Episode;
    season?: Season;
    url: string;
    quality: string;
    subtitles: SubtitleTrack[];
  } | null>(null);
  // Счётчик retry при ошибке воспроизведения
  const retryCount = useRef(0);
  const maxRetries = 3;
  // Флаг что видео загружено
  const videoLoaded = useRef(false);
  // Флаг что переключаем серию
  const switchingEpisode = useRef(false);
  // Длительность видео
  const videoDuration = useRef(0);

  useEffect(() => {
    activateKeepAwakeAsync().then((r) => console.log('activateKeepAwakeAsync', r));
    return () => {
      deactivateKeepAwake().then((r) => console.log('deactivateKeepAwake', r));
      StatusBar.setHidden(false);
      NavigationBar.setVisibilityAsync('visible');
    };
  }, []);

  // Загружаем VTT при смене выбранного субтитра
  useEffect(() => {
    vttCuesRef.current = [];

    if (selectedSubtitleIndex === null || !subtitles[selectedSubtitleIndex]) return;

    const url = subtitles[selectedSubtitleIndex].url;
    console.log('[Subtitles] Loading VTT:', url);

    fetch(url)
      .then((r) => r.text())
      .then((text) => {
        const cues = parseVtt(text);
        console.log('[Subtitles] Parsed cues:', cues.length);
        vttCuesRef.current = cues;
      })
      .catch((e) => {
        console.error('[Subtitles] Failed to load VTT:', e);
      });
  }, [selectedSubtitleIndex, subtitles]);

  // Проверяем наличие незавершённой загрузки при смене серии/фильма
  useEffect(() => {
    if (!movie.title) return;
    const titleParts = [movie.title, selectedSeason?.title, selectedEpisode?.title]
      .filter(Boolean)
      .join(' - ');
    DownloadService.getPartialDownloadCount(titleParts).then(setPartialSegments);
  }, [movie.title, selectedSeason?.id, selectedEpisode?.id]);

  // Фильтруем серии по выбранному сезону
  const filteredEpisodes =
    movieData?.episodes?.filter(
      (episode) => !selectedSeason || episode.seasonId === selectedSeason.id,
    ) || [];

  // Получаем следующую серию
  const getNextEpisode = useCallback((): { episode: Episode; season?: Season } | null => {
    if (!movieData?.episodes || !selectedEpisode) return null;

    const allEpisodes = movieData.episodes;
    const currentIndex = allEpisodes.findIndex(
      (ep) => ep.id === selectedEpisode.id && ep.seasonId === selectedEpisode.seasonId,
    );

    if (currentIndex === -1 || currentIndex >= allEpisodes.length - 1) {
      return null;
    }

    const nextEpisode = allEpisodes[currentIndex + 1];

    if (nextEpisode.seasonId !== selectedEpisode.seasonId && movieData.seasons) {
      const nextSeason = movieData.seasons.find((s) => s.id === nextEpisode.seasonId);
      return { episode: nextEpisode, season: nextSeason };
    }

    return { episode: nextEpisode };
  }, [movieData, selectedEpisode]);

  // Прячем/показываем header при входе/выходе из fullscreen.
  // Справа в шапке — меню «⋮»: автовоспроизведение (для сериалов) и таймер сна.
  const isSeries = !!movieData?.episodes?.length;
  /** Что будет загружено: «Перевод · Сезон · Серия» — подпись под кнопкой загрузки */
  const selectionSummary = [
    selectedTranslation?.title,
    selectedSeason?.title,
    selectedEpisode?.title,
  ]
    .filter(Boolean)
    .join(' · ');
  const nextEpisode = getNextEpisode();
  const nextEpisodeHint = nextEpisode
    ? `Следующая: ${nextEpisode.episode.title}${nextEpisode.season ? ` (${nextEpisode.season.title})` : ''}`
    : undefined;
  // Постер для списков: из поиска фильм приходит без него — берём со страницы
  const pagePoster = movieData?.info?.poster;
  useEffect(() => {
    navigation.setOptions({
      headerShown: !isFullscreen,
      headerRight: () => (
        <PlayerMenu
          autoPlay={
            isSeries ? { value: autoPlay, onChange: setAutoPlay, hint: nextEpisodeHint } : undefined
          }
          movie={{ ...movie, poster: movie.poster ?? pagePoster }}
        />
      ),
    });
  }, [isFullscreen, navigation, isSeries, autoPlay, nextEpisodeHint, movie, pagePoster]);

  // Предзагрузка URL следующей серии
  const preloadNextEpisode = useCallback(async () => {
    const next = getNextEpisode();
    if (!next) {
      preloadedNextEpisode.current = null;
      return;
    }

    if (
      preloadedNextEpisode.current?.episode.id === next.episode.id &&
      preloadedNextEpisode.current?.episode.seasonId === next.episode.seasonId
    ) {
      return;
    }

    console.log('[Preload] Starting preload for:', next.episode.title);

    try {
      const result = await RezkaService.getVideoUrlWithRetry(
        movie.url,
        movieData?.id || '',
        selectedTranslation?.id || '',
        selectedTranslation?.slug,
        next.season?.id || selectedSeason?.id,
        next.episode.id,
        3,
      );

      preloadedNextEpisode.current = {
        episode: next.episode,
        season: next.season,
        url: result.url,
        quality: result.quality,
        subtitles: result.subtitles,
      };

      console.log('[Preload] Preloaded successfully:', next.episode.title);
    } catch (err) {
      console.error('[Preload] Failed:', err);
      preloadedNextEpisode.current = null;
    }
  }, [getNextEpisode, movie.url, selectedTranslation?.id, selectedSeason?.id]);

  // Переключение на следующую серию
  const playNextEpisode = useCallback(async () => {
    if (isLoadingNextEpisode.current || loadingVideo || switchingEpisode.current) return;

    const next = getNextEpisode();
    if (!next) return;

    switchingEpisode.current = true;
    isLoadingNextEpisode.current = true;

    const preloaded = preloadedNextEpisode.current;
    const hasPreloaded =
      preloaded &&
      preloaded.episode.id === next.episode.id &&
      preloaded.episode.seasonId === next.episode.seasonId;

    if (hasPreloaded) {
      console.log('[playNextEpisode] Using preloaded URL');

      if (next.season) setSelectedSeason(next.season);
      setSelectedEpisode(next.episode);
      setVideoUrl(preloaded.url);
      setVideoQuality(preloaded.quality);
      setSubtitles(preloaded.subtitles);
      setSelectedSubtitleIndex(
        resolveSubtitleIndex(
          preloaded.subtitles,
          lastSubtitleTitle.current,
          selectedTranslation?.title,
        ),
      );
      videoLoaded.current = false;

      HistoryService.saveLastWatch({
        movie,
        translationId: selectedTranslation?.id,
        translationTitle: selectedTranslation?.title,
        seasonId: next.season?.id || selectedSeason?.id,
        seasonTitle: next.season?.title || selectedSeason?.title,
        episodeId: next.episode.id,
        episodeTitle: next.episode.title,
      });

      preloadedNextEpisode.current = null;
    } else {
      console.log('[playNextEpisode] Loading URL...');

      if (next.season) setSelectedSeason(next.season);
      setSelectedEpisode(next.episode);
      setLoadingVideo(true);
      setError(null);
      setLoadingStatus('Загрузка следующей серии...');

      try {
        const result = await RezkaService.getVideoUrlWithRetry(
          movie.url,
          movieData?.id || '',
          selectedTranslation?.id || '',
          selectedTranslation?.slug,
          next.season?.id || selectedSeason?.id,
          next.episode.id,
          5,
          (attempt, maxAttempts, quality) => {
            setLoadingStatus(
              `Попытка ${attempt}/${maxAttempts}... ${quality ? `(${quality})` : ''}`,
            );
          },
        );

        setVideoUrl(result.url);
        setVideoQuality(result.quality);
        setSubtitles(result.subtitles);
        setSelectedSubtitleIndex(
          resolveSubtitleIndex(
            result.subtitles,
            lastSubtitleTitle.current,
            selectedTranslation?.title,
          ),
        );
        videoLoaded.current = false;
        setLoadingStatus('');

        HistoryService.saveLastWatch({
          movie,
          translationId: selectedTranslation?.id,
          translationTitle: selectedTranslation?.title,
          seasonId: next.season?.id || selectedSeason?.id,
          seasonTitle: next.season?.title || selectedSeason?.title,
          episodeId: next.episode.id,
          episodeTitle: next.episode.title,
        });
      } catch (err) {
        setError('Не удалось загрузить следующую серию');
        setLoadingStatus('');
      } finally {
        setLoadingVideo(false);
      }
    }

    setTimeout(() => {
      isLoadingNextEpisode.current = false;
      switchingEpisode.current = false;
    }, 500);
  }, [getNextEpisode, loadingVideo, movie, selectedTranslation, selectedSeason]);

  // Обработчик загрузки видео
  const handleLoad = useCallback(
    (data: { duration: number }) => {
      console.log('[Player] Video loaded, duration:', data.duration);
      videoDuration.current = data.duration;
      videoLoaded.current = true;
      retryCount.current = 0;
      preloadNextEpisode();
    },
    [preloadNextEpisode],
  );

  // Список серий вынесен отдельно: React Compiler выводит зависимость по
  // самому короткому пути, поэтому в deps должно стоять то же значение.
  const episodes = movieData?.episodes;

  // Обработчик прогресса
  const handleProgress = useCallback(
    (data: OnProgressData) => {
      currentTimeRef.current = data.currentTime;
      if (vttCuesRef.current.length > 0) {
        setSubtitleCue({
          trackIndex: selectedSubtitleIndex,
          text: getCurrentCue(vttCuesRef.current, data.currentTime),
        });
      }
      const remaining = videoDuration.current - data.currentTime;

      if (
        videoDuration.current > 0 &&
        remaining < 1 &&
        remaining >= 0 &&
        !switchingEpisode.current
      ) {
        if (autoPlay && episodes && episodes.length > 0) {
          console.log('[Player] Near end, switching to next episode');
          playNextEpisode();
        }
      }
    },
    [autoPlay, episodes, playNextEpisode, selectedSubtitleIndex],
  );

  // Обработчик окончания видео
  const handleEnd = useCallback(() => {
    console.log('[Player] Video ended');
    if (autoPlay && episodes && episodes.length > 0 && !switchingEpisode.current) {
      playNextEpisode();
    }
  }, [autoPlay, episodes, playNextEpisode]);

  // Обработчик ошибки
  const handleError = useCallback(
    (error: any) => {
      console.error('[Player] Error:', error);

      if (retryCount.current < maxRetries) {
        retryCount.current++;
        console.log(`[Player] Retrying ${retryCount.current}/${maxRetries}...`);

        RezkaService.getVideoUrlWithRetry(
          movie.url,
          movieData?.id || '',
          selectedTranslation?.id || '',
          selectedTranslation?.slug,
          selectedSeason?.id,
          selectedEpisode?.id,
          3,
        )
          .then((result) => {
            setVideoUrl(result.url);
            setVideoQuality(result.quality);
          })
          .catch(() => {
            setError('Ошибка воспроизведения');
          });
      } else {
        setError('Ошибка воспроизведения видео');
      }
    },
    [movie.url, selectedTranslation?.id, selectedSeason?.id, selectedEpisode?.id],
  );

  // Перехватываем нативный fullscreen и заменяем своим
  const handleFullscreenPresent = useCallback(() => {
    interceptingNativeFullscreen.current = true;
    videoRef.current?.dismissFullscreenPlayer();
    // Если уже в fake fullscreen — нативная кнопка работает как выход
    setIsFullscreen((prev) => {
      const entering = !prev;
      StatusBar.setHidden(entering, 'fade');
      NavigationBar.setVisibilityAsync(entering ? 'hidden' : 'visible');
      return entering;
    });
  }, []);

  const handleFullscreenDismiss = useCallback(() => {
    if (interceptingNativeFullscreen.current) {
      interceptingNativeFullscreen.current = false;
      return;
    }
    setIsFullscreen(false);
    StatusBar.setHidden(false, 'fade');
    NavigationBar.setVisibilityAsync('visible');
  }, []);

  const handleExitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    StatusBar.setHidden(false, 'fade');
    NavigationBar.setVisibilityAsync('visible');
  }, []);

  // Выбор сезона: если текущая серия не из него, переключаемся на первую.
  // Остальные места, меняющие сезон, задают серию явно, поэтому правка нужна только здесь.
  const handleSeasonSelect = useCallback(
    (season: Season) => {
      setSelectedSeason(season);

      const episodesInSeason =
        movieData?.episodes?.filter((episode) => episode.seasonId === season.id) || [];
      if (episodesInSeason.length === 0) return;

      const currentStillThere = episodesInSeason.some(
        (ep) => ep.id === selectedEpisode?.id && ep.seasonId === selectedEpisode?.seasonId,
      );
      if (!currentStillThere) {
        setSelectedEpisode(episodesInSeason[0]);
      }
    },
    [movieData?.episodes, selectedEpisode?.id, selectedEpisode?.seasonId],
  );

  // Сбрасываем URL при изменении выбора
  const prevTranslation = useRef(selectedTranslation?.id);
  const prevSeason = useRef(selectedSeason?.id);
  const prevEpisode = useRef(selectedEpisode?.id);
  const prevTranslationForSeasons = useRef<string | undefined>(undefined);

  // Перезагружаем сезоны/серии при смене перевода (включая первоначальный)
  useEffect(() => {
    if (!movieData?.id || !selectedTranslation || !movieData.seasons) return;
    if (prevTranslationForSeasons.current === selectedTranslation.id) return;

    const isInitial = prevTranslationForSeasons.current === undefined;
    prevTranslationForSeasons.current = selectedTranslation.id;

    RezkaService.getSeasonsAndEpisodes(movieData.id, selectedTranslation.id)
      .then(({ seasons, episodes }) => {
        if (seasons.length === 0 && episodes.length === 0) return;
        setMovieData((prev) =>
          prev
            ? {
                ...prev,
                seasons: seasons.length > 0 ? seasons : prev.seasons,
                episodes: episodes.length > 0 ? episodes : prev.episodes,
              }
            : prev,
        );
        if (!isInitial) {
          if (seasons.length > 0) setSelectedSeason(seasons[0]);
          if (episodes.length > 0) setSelectedEpisode(episodes[0]);
        }
      })
      .catch((err) => console.error('[PlayerScreen] Failed to reload seasons:', err));
  }, [selectedTranslation?.id, movieData?.id]);

  useEffect(() => {
    if (isLoadingNextEpisode.current) {
      prevEpisode.current = selectedEpisode?.id;
      return;
    }

    const translationChanged = prevTranslation.current !== selectedTranslation?.id;
    const seasonChanged = prevSeason.current !== selectedSeason?.id;
    const episodeChanged = prevEpisode.current !== selectedEpisode?.id;

    prevTranslation.current = selectedTranslation?.id;
    prevSeason.current = selectedSeason?.id;
    prevEpisode.current = selectedEpisode?.id;

    if (selectedTranslation && (translationChanged || seasonChanged || episodeChanged)) {
      setVideoUrl(null);
      preloadedNextEpisode.current = null;
      videoLoaded.current = false;
    }
  }, [selectedTranslation, selectedSeason, selectedEpisode]);

  // Раскладываем загруженные данные по состоянию: выбор берём из resume,
  // иначе первые доступные перевод/сезон/серию.
  const applyMovieData = useCallback(
    (data: MovieData) => {
      setMovieData(data);

      if (resume) {
        if (resume.translationId && data.translations.length > 0) {
          const translation = data.translations.find((t) => t.id === resume.translationId);
          setSelectedTranslation(translation || pickDefaultTranslation(data.translations));
        } else if (data.translations.length > 0) {
          setSelectedTranslation(pickDefaultTranslation(data.translations));
        }

        if (resume.seasonId && data.seasons && data.seasons.length > 0) {
          const season = data.seasons.find((s) => s.id === resume.seasonId);
          setSelectedSeason(season || data.seasons[0]);
        } else if (data.seasons && data.seasons.length > 0) {
          setSelectedSeason(data.seasons[0]);
        }

        if (data.episodes && data.episodes.length > 0) {
          if (resume.episodeId) {
            const episode = data.episodes.find(
              (e) => e.id === resume.episodeId && e.seasonId === resume.seasonId,
            );
            setSelectedEpisode(episode || data.episodes[0]);
          } else {
            setSelectedEpisode(data.episodes[0]);
          }
        }
      } else {
        if (data.translations.length > 0) {
          setSelectedTranslation(pickDefaultTranslation(data.translations));
        }

        if (data.seasons && data.seasons.length > 0) {
          setSelectedSeason(data.seasons[0]);
        }

        if (data.episodes && data.episodes.length > 0) {
          setSelectedEpisode(data.episodes[0]);
        }
      }
    },
    [resume],
  );

  // Загрузка данных фильма при открытии экрана. Состояние меняется только в
  // колбэках промиса; cancelled защищает от ответа, пришедшего после ухода с экрана.
  useEffect(() => {
    let cancelled = false;

    RezkaService.getMovieData(movie.url)
      .then((data) => {
        if (!cancelled) applyMovieData(data);
      })
      .catch(() => {
        if (!cancelled) setError('Ошибка при загрузке данных фильма');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [movie.url, applyMovieData]);

  const loadVideoUrl = async () => {
    if (movieData?.translations && movieData.translations.length > 0 && !selectedTranslation) {
      setError('Выберите перевод');
      return;
    }

    try {
      setLoadingVideo(true);
      setError(null);
      setVideoUrl(null);
      setVideoQuality(null);
      setLoadingStatus('Запуск загрузки...');

      const result = await RezkaService.getVideoUrlWithRetry(
        movie.url,
        movieData?.id || '',
        selectedTranslation?.id || '',
        selectedTranslation?.slug,
        selectedSeason?.id,
        selectedEpisode?.id,
        5,
        (attempt, maxAttempts, quality) => {
          setLoadingStatus(`Попытка ${attempt}/${maxAttempts}... ${quality ? `(${quality})` : ''}`);
        },
      );

      // Если вернулся iframe/embed URL внешнего плеера — разрешаем через WebView
      if (RezkaService.isExternalPlayerUrl(result.url)) {
        console.log('[PlayerScreen] External player detected, resolving via WebView:', result.url);
        setLoadingStatus('Загрузка внешнего плеера...');
        setExternalIframeUrl(result.url);
        // loadingVideo остаётся true до тех пор пока WebView не пришлёт реальный URL
        return;
      }

      setVideoUrl(result.url);
      setVideoQuality(result.quality);
      setSubtitles(result.subtitles);
      setSelectedSubtitleIndex(
        resolveSubtitleIndex(
          result.subtitles,
          lastSubtitleTitle.current,
          selectedTranslation?.title,
        ),
      );
      setPaused(false);
      setLoadingStatus('');

      HistoryService.saveLastWatch({
        movie,
        translationId: selectedTranslation?.id,
        translationTitle: selectedTranslation?.title,
        seasonId: selectedSeason?.id,
        seasonTitle: selectedSeason?.title,
        episodeId: selectedEpisode?.id,
        episodeTitle: selectedEpisode?.title,
      });
    } catch (err) {
      let errorMessage = 'Ошибка при получении ссылки на видео';
      if (err instanceof Error) {
        errorMessage = `${errorMessage}\n\nДетали: ${err.message}`;
      }

      errorMessage += '\n\nПараметры запроса:';
      if (selectedTranslation) errorMessage += `\n• Озвучка: ${selectedTranslation.title}`;
      if (selectedSeason) errorMessage += `\n• Сезон: ${selectedSeason.title}`;
      if (selectedEpisode) errorMessage += `\n• Серия: ${selectedEpisode.title}`;

      setError(errorMessage);
      setLoadingStatus('');
    } finally {
      setLoadingVideo(false);
    }
  };

  // JS, который вставляется в WebView внешнего плеера.
  // Перехватывает fetch/XHR ответы и video-элементы, ищет .m3u8 / .mp4 URL.
  const externalPlayerInjectedJS = `
    (function() {
      function postVideo(url) {
        if (!url || typeof url !== 'string') return;
        if (/\\.(m3u8|mp4)(\\?|$|:)/i.test(url) || url.includes(':hls:')) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'videoUrl', url }));
        }
      }

      // Перехват fetch + читаем тело ответа
      const origFetch = window.fetch;
      window.fetch = async function(...args) {
        const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        postVideo(reqUrl);
        const resp = await origFetch.apply(this, args);
        try {
          const clone = resp.clone();
          clone.text().then(text => {
            const hits = text.match(/https?:\\/\\/[^"'\\s]+\\.(m3u8|mp4)[^"'\\s]*/gi);
            if (hits) hits.forEach(postVideo);
          }).catch(() => {});
        } catch(e) {}
        return resp;
      };

      // Перехват XHR + читаем ответ
      const origOpen = XMLHttpRequest.prototype.open;
      const origSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function(method, url) {
        this._rurl = url; postVideo(url);
        return origOpen.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function() {
        this.addEventListener('load', function() {
          try {
            const hits = this.responseText.match(/https?:\\/\\/[^"'\\s]+\\.(m3u8|mp4)[^"'\\s]*/gi);
            if (hits) hits.forEach(postVideo);
          } catch(e) {}
        });
        return origSend.apply(this, arguments);
      };

      // Наблюдаем за <video> и <source>
      function checkNode(node) {
        if (!node || !node.tagName) return;
        if (node.tagName === 'VIDEO' || node.tagName === 'SOURCE') postVideo(node.src || node.getAttribute('src'));
        if (node.querySelectorAll) node.querySelectorAll('video,source').forEach(el => postVideo(el.src || el.getAttribute('src')));
      }
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(checkNode)))
        .observe(document.documentElement, { childList: true, subtree: true });

      // Проверяем уже существующие элементы
      document.querySelectorAll('video,source').forEach(el => postVideo(el.src || el.getAttribute('src')));
    })();
    true;
  `;

  const handleExternalPlayerMessage = useCallback((event: any) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'videoUrl' && msg.url) {
        console.log('[ExternalPlayer] Resolved video URL:', msg.url);
        setExternalIframeUrl(null);
        setVideoUrl(msg.url);
        setVideoQuality('external');
        setLoadingVideo(false);
        setLoadingStatus('');
      }
    } catch {}
  }, []);

  // Переход к другой части франшизы — это движение «вбок», а не «вглубь»,
  // поэтому replace, а не push: иначе стек копил бы экраны плеера, и каждый
  // из них продолжал бы играть видео (звук из нескольких сразу, свой ExoPlayer
  // с буфером и MediaCodec-сессией на каждый).
  const openFranchisePart = useCallback(
    (part: FranchisePart) => {
      if (!part.url || part.isCurrent) return;
      navigation.replace('Player', {
        movie: {
          id: part.url.split('/').filter(Boolean).pop() || part.url,
          title: part.title,
          year: part.year?.match(/\d{4}/)?.[0],
          rating: part.rating,
          url: part.url,
        },
      });
    },
    [navigation],
  );

  const handleDownload = useCallback(async () => {
    if (!videoUrl) return;

    const titleParts = [movie.title, selectedSeason?.title, selectedEpisode?.title]
      .filter(Boolean)
      .join(' - ');

    const selectedSubtitle =
      selectedSubtitleIndex !== null ? subtitles[selectedSubtitleIndex] : undefined;

    setIsDownloading(true);
    setDownloadPercent(0);

    try {
      const cancel = await DownloadService.startDownload({
        videoUrl,
        title: titleParts,
        subtitleUrl: selectedSubtitle?.url,
        onProgress: ({ percent }) => setDownloadPercent(percent),
        onComplete: (item) => {
          setIsDownloading(false);
          setDownloadPercent(0);
          setPartialSegments(0);
          Alert.alert(
            'Готово',
            `Видео сохранено (${item.segmentCount} сегментов).\nМожно смотреть offline.`,
          );
        },
        onError: (e) => {
          setIsDownloading(false);
          setDownloadPercent(0);
          DownloadService.getPartialDownloadCount(titleParts).then(setPartialSegments);
          Alert.alert('Ошибка скачивания', e.message);
        },
      });
      cancelDownloadRef.current = cancel;
    } catch {
      setIsDownloading(false);
      Alert.alert('Ошибка', 'Не удалось начать загрузку');
    }
  }, [videoUrl, movie.title, selectedSeason, selectedEpisode, selectedSubtitleIndex, subtitles]);

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={styles.loadingText}>Загрузка...</Text>
      </View>
    );
  }

  if (!movieData) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Нет данных о фильме</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.rootContainer,
        isLandscape && !isFullscreen && styles.rootContainerLandscape,
        !isFullscreen && { paddingBottom: insets.bottom },
      ]}
    >
      {/* Невидимый WebView для разрешения внешних iframe-плееров */}
      {externalIframeUrl && (
        <WebView
          style={styles.hiddenWebView}
          source={{ uri: externalIframeUrl }}
          injectedJavaScript={externalPlayerInjectedJS}
          onMessage={handleExternalPlayerMessage}
          javaScriptEnabled
          domStorageEnabled
          userAgent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        />
      )}

      {/* Видеоплеер / заглушка */}
      <View
        style={
          isFullscreen
            ? styles.videoWrapperFullscreen
            : isLandscape
              ? styles.videoWrapperLandscape
              : styles.videoWrapper
        }
      >
        {videoUrl ? (
          <>
            <View style={styles.videoContainer}>
              <Video
                ref={videoRef}
                source={{ uri: videoUrl }}
                style={styles.video}
                controls={true}
                resizeMode="contain"
                paused={paused}
                viewType={ViewType.TEXTURE}
                onLoad={handleLoad}
                onProgress={handleProgress}
                onEnd={handleEnd}
                onError={handleError}
                onFullscreenPlayerWillPresent={handleFullscreenPresent}
                onFullscreenPlayerWillDismiss={handleFullscreenDismiss}
              />
              {videoQuality && !isFullscreen && (
                <View style={styles.qualityBadge}>
                  <Text style={styles.qualityBadgeText}>{videoQuality}</Text>
                </View>
              )}
            </View>
            {subtitleText ? (
              <View style={styles.subtitleOverlay} pointerEvents="none">
                <Text style={styles.subtitleText}>{subtitleText}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.videoInnerPlaceholder}>
            {loadingVideo ? (
              <>
                <ActivityIndicator size="large" color={theme.accent} />
                <Text style={styles.videoPlaceholderText}>{loadingStatus || 'Загрузка...'}</Text>
              </>
            ) : (
              <Text style={styles.videoPlaceholderText}>
                Выберите озвучку{movieData.seasons ? ', сезон и серию' : ''}
                {'\n'}и нажмите «Загрузить видео»
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Прокручиваемый контент */}
      <ScrollView
        style={[
          styles.scrollContainer,
          isLandscape && !isFullscreen && styles.scrollContainerLandscape,
        ]}
      >
        <View style={styles.content}>
          {/* Блок с ошибкой */}
          {error && (
            <View style={styles.errorBanner}>
              <View style={styles.errorContent}>
                <Text style={styles.errorTitle}>Ошибка</Text>
                <Text style={styles.errorMessage}>{error}</Text>
                <TouchableOpacity
                  style={[styles.errorCloseButton, { backgroundColor: theme.accentStrong }]}
                  onPress={() => setError(null)}
                >
                  <Text style={[styles.errorCloseButtonText, { color: theme.onAccent }]}>
                    Закрыть и попробовать другую серию
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.titleRow}>
            <Text style={styles.title}>{movie.title}</Text>
            {movieData.info && (
              <TouchableOpacity
                style={[
                  styles.infoButton,
                  infoExpanded && {
                    backgroundColor: theme.accentSoft,
                    borderColor: theme.accentBorder,
                  },
                ]}
                onPress={() => setInfoExpanded((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={isSeries ? 'Информация о сериале' : 'Информация о фильме'}
                accessibilityState={{ expanded: infoExpanded }}
                hitSlop={8}
              >
                <Ionicons name="information-circle-outline" size={18} color={theme.accent} />
                <Text style={[styles.infoButtonText, { color: theme.accent }]}>
                  {isSeries ? 'О сериале' : 'О фильме'}
                </Text>
                <Ionicons
                  name={infoExpanded ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={theme.accent}
                />
              </TouchableOpacity>
            )}
          </View>

          {infoExpanded && movieData.info && (
            <MovieInfoCard
              info={movieData.info}
              onPersonPress={(person) => navigation.push('Person', { person })}
            />
          )}

          {/* Селектор субтитров */}
          {subtitles.length > 0 && (
            <View style={styles.selectorContainer}>
              <Text style={styles.selectorLabel}>Субтитры:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <TouchableOpacity
                  style={[
                    styles.selectorButton,
                    selectedSubtitleIndex === null && {
                      backgroundColor: theme.accentStrong,
                      borderColor: theme.accentStrong,
                    },
                  ]}
                  onPress={() => {
                    setSelectedSubtitleIndex(null);
                    lastSubtitleTitle.current = null;
                  }}
                >
                  <Text
                    style={[
                      styles.selectorButtonText,
                      selectedSubtitleIndex === null && { color: theme.onAccent },
                    ]}
                  >
                    Выкл
                  </Text>
                </TouchableOpacity>
                {subtitles.map((sub, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.selectorButton,
                      selectedSubtitleIndex === index && {
                        backgroundColor: theme.accentStrong,
                        borderColor: theme.accentStrong,
                      },
                    ]}
                    onPress={() => {
                      setSelectedSubtitleIndex(index);
                      lastSubtitleTitle.current = sub.title;
                    }}
                  >
                    <Text
                      style={[
                        styles.selectorButtonText,
                        selectedSubtitleIndex === index && { color: theme.onAccent },
                      ]}
                    >
                      {sub.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Селектор переводов */}
          {movieData.translations.length > 0 && (
            <View style={styles.selectorContainer}>
              <Text style={styles.selectorLabel}>Перевод:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {visibleTranslations(
                  movieData.translations,
                  hidePremium,
                  selectedTranslation?.id,
                ).map((translation) => (
                  <TouchableOpacity
                    key={translation.id}
                    style={[
                      styles.selectorButton,
                      selectedTranslation?.id === translation.id && {
                        backgroundColor: theme.accentStrong,
                        borderColor: theme.accentStrong,
                      },
                    ]}
                    onPress={() => setSelectedTranslation(translation)}
                  >
                    <Text
                      style={[
                        styles.selectorButtonText,
                        selectedTranslation?.id === translation.id && { color: theme.onAccent },
                      ]}
                    >
                      {translation.title}
                      {translation.premium && <Text style={styles.premiumBadge}> ★ Premium</Text>}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* «Не можешь выбрать озвучку?» — популярность озвучек среди зрителей */}
              {movieData.translatorStats && movieData.translatorStats.length > 0 && (
                <>
                  <TouchableOpacity onPress={() => setShowTranslatorStats((v) => !v)}>
                    <Text style={[styles.statsToggle, { color: theme.accent }]}>
                      {showTranslatorStats ? '▾' : '▸'} Не можешь выбрать озвучку?
                    </Text>
                  </TouchableOpacity>
                  {showTranslatorStats && (
                    <View style={styles.statsBox}>
                      <Text style={styles.statsTitle}>Популярность озвучек для этого тайтла</Text>
                      {movieData.translatorStats.map((stat) => {
                        const translation = movieData.translations.find(
                          (t) => t.id === stat.translationId,
                        );
                        if (
                          hidePremium &&
                          translation?.premium &&
                          translation.id !== selectedTranslation?.id
                        ) {
                          return null;
                        }
                        const isSelected =
                          !!translation && selectedTranslation?.id === translation.id;
                        return (
                          <TouchableOpacity
                            key={stat.title}
                            style={styles.statsRow}
                            disabled={!translation}
                            onPress={() => translation && setSelectedTranslation(translation)}
                          >
                            <View style={styles.statsRowHeader}>
                              <Text
                                style={[
                                  styles.statsRowTitle,
                                  isSelected && { color: theme.accent, fontWeight: 'bold' },
                                ]}
                                numberOfLines={1}
                              >
                                {stat.title}
                                {translation?.premium && (
                                  <Text style={styles.premiumBadge}> ★ Premium</Text>
                                )}
                              </Text>
                              <Text style={styles.statsRowPercent}>
                                {stat.percent.toFixed(stat.percent < 10 ? 2 : 1)}%
                              </Text>
                            </View>
                            <View style={styles.statsBarTrack}>
                              <View
                                style={[
                                  styles.statsBarFill,
                                  {
                                    width: `${Math.max(stat.percent, 1)}%`,
                                    backgroundColor: theme.accent,
                                  },
                                ]}
                              />
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                      <Text style={styles.statsFootnote}>
                        На основе текущих предпочтений всех зрителей rezka. Нажмите на озвучку,
                        чтобы выбрать её.
                      </Text>
                    </View>
                  )}
                </>
              )}
            </View>
          )}

          {/* Селектор сезонов */}
          {movieData.seasons && movieData.seasons.length > 0 && (
            <View style={styles.selectorContainer}>
              <Text style={styles.selectorLabel}>Сезон:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {movieData.seasons.map((season) => (
                  <TouchableOpacity
                    key={season.id}
                    style={[
                      styles.selectorButton,
                      selectedSeason?.id === season.id && {
                        backgroundColor: theme.accentStrong,
                        borderColor: theme.accentStrong,
                      },
                    ]}
                    onPress={() => handleSeasonSelect(season)}
                  >
                    <Text
                      style={[
                        styles.selectorButtonText,
                        selectedSeason?.id === season.id && { color: theme.onAccent },
                      ]}
                    >
                      {season.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Селектор серий */}
          {filteredEpisodes.length > 0 && (
            <View style={styles.selectorContainer}>
              <Text style={styles.selectorLabel}>Серия:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {filteredEpisodes.map((episode) => (
                  <TouchableOpacity
                    key={`${episode.seasonId}-${episode.id}`}
                    style={[
                      styles.selectorButton,
                      selectedEpisode?.id === episode.id &&
                        selectedEpisode?.seasonId === episode.seasonId && {
                          backgroundColor: theme.accentStrong,
                          borderColor: theme.accentStrong,
                        },
                    ]}
                    onPress={() => setSelectedEpisode(episode)}
                  >
                    <Text
                      style={[
                        styles.selectorButtonText,
                        selectedEpisode?.id === episode.id &&
                          selectedEpisode?.seasonId === episode.seasonId && {
                            color: theme.onAccent,
                          },
                      ]}
                    >
                      {episode.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* Кнопка загрузки видео */}
          <TouchableOpacity
            style={[
              styles.getUrlButton,
              { backgroundColor: theme.accentStrong },
              (loadingVideo ||
                (movieData?.translations &&
                  movieData.translations.length > 0 &&
                  !selectedTranslation)) &&
                styles.getUrlButtonDisabled,
            ]}
            onPress={loadVideoUrl}
            disabled={
              loadingVideo ||
              (movieData?.translations && movieData.translations.length > 0 && !selectedTranslation)
            }
          >
            {loadingVideo ? (
              <View style={styles.buttonContent}>
                <ActivityIndicator color="#fff" />
                <Text style={[styles.getUrlButtonText, { color: theme.onAccent, marginLeft: 8 }]}>
                  Загрузка...
                </Text>
              </View>
            ) : (
              <>
                <Text style={[styles.getUrlButtonText, { color: theme.onAccent }]}>
                  {videoUrl ? 'Перезагрузить видео' : 'Загрузить видео'}
                </Text>
                {selectionSummary ? (
                  <Text
                    style={[styles.getUrlButtonHint, { color: theme.onAccent }]}
                    numberOfLines={1}
                  >
                    {selectionSummary}
                  </Text>
                ) : null}
              </>
            )}
          </TouchableOpacity>

          {/* Кнопка скачивания */}
          {videoUrl &&
            (isDownloading ? (
              <View style={styles.downloadContainer}>
                <Text style={styles.downloadLabel}>
                  Скачивание... {downloadPercent.toFixed(2)}%
                </Text>
                <View style={styles.progressBarTrack}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { width: `${downloadPercent}%`, backgroundColor: theme.accent },
                    ]}
                  />
                </View>
                <TouchableOpacity
                  style={styles.cancelDownloadButton}
                  onPress={() => {
                    cancelDownloadRef.current?.();
                    setIsDownloading(false);
                    setDownloadPercent(0);
                  }}
                >
                  <Text style={styles.cancelDownloadText}>Отменить</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.downloadButton} onPress={handleDownload}>
                <Text style={[styles.downloadButtonText, { color: theme.accent }]}>
                  {partialSegments > 0
                    ? `⬇ Докачать (${partialSegments} сегм. готово)`
                    : '⬇ Скачать'}
                </Text>
              </TouchableOpacity>
            ))}

          {/* Все части франшизы */}
          {movieData.franchise && movieData.franchise.parts.length > 0 && (
            <View style={styles.franchiseContainer}>
              <TouchableOpacity
                style={[
                  styles.franchiseHeader,
                  franchiseExpanded && styles.franchiseHeaderExpanded,
                ]}
                onPress={() => setFranchiseExpanded((prev) => !prev)}
              >
                <Text style={styles.franchiseTitle}>{movieData.franchise.title}</Text>
                <Text style={[styles.franchiseToggle, { color: theme.accent }]}>
                  {franchiseExpanded ? '▲' : `▼ ${movieData.franchise.parts.length}`}
                </Text>
              </TouchableOpacity>
              {franchiseExpanded &&
                movieData.franchise.parts.map((part, index) => (
                  <TouchableOpacity
                    key={`${part.num ?? index}-${part.title}`}
                    style={[
                      styles.franchiseItem,
                      part.isCurrent && { backgroundColor: theme.accentSoft },
                    ]}
                    onPress={() => openFranchisePart(part)}
                    disabled={part.isCurrent || !part.url}
                  >
                    {part.num ? <Text style={styles.franchiseNum}>{part.num}</Text> : null}
                    <View style={styles.franchiseItemBody}>
                      <Text
                        style={[
                          styles.franchiseItemTitle,
                          { color: theme.accent },
                          part.isCurrent && styles.franchiseItemTitleCurrent,
                        ]}
                        numberOfLines={2}
                      >
                        {part.title}
                      </Text>
                      {part.year ? <Text style={styles.franchiseYear}>{part.year}</Text> : null}
                    </View>
                    {part.rating ? <Text style={styles.franchiseRating}>{part.rating}</Text> : null}
                  </TouchableOpacity>
                ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#1a1a1a',
  },
  rootContainerLandscape: {
    flexDirection: 'row',
  },
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoWrapper: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
  },
  videoWrapperLandscape: {
    width: '30%',
    backgroundColor: '#000',
  },
  scrollContainerLandscape: {
    flex: 1,
  },
  videoWrapperFullscreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: '#000',
  },
  videoContainer: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  subtitleOverlay: {
    position: 'absolute',
    bottom: 40,
    left: 8,
    right: 8,
    alignItems: 'center',
    zIndex: 999,
    elevation: 999,
  },
  subtitleText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 4,
    overflow: 'hidden',
  },
  exitFullscreenBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1001,
    elevation: 1001,
  },
  exitFullscreenText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  qualityBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 122, 255, 0.9)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  qualityBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  videoInnerPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  videoPlaceholderText: {
    color: '#888',
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginTop: 8,
  },
  scrollContainer: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  errorBanner: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    padding: 16,
    marginBottom: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#ff6b6b',
  },
  errorContent: {
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ff6b6b',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    color: '#fff',
    lineHeight: 20,
    marginBottom: 12,
  },
  errorCloseButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  errorCloseButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  title: {
    flex: 1,
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  infoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#444',
    backgroundColor: '#2a2a2a',
  },
  infoButtonText: {
    fontSize: 13,
    fontWeight: '600',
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
  },
  selectorContainer: {
    marginBottom: 20,
  },
  selectorLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 8,
  },
  selectorButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#444',
  },
  selectorButtonText: {
    fontSize: 14,
    color: '#ffffff',
  },
  premiumBadge: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#f5b301',
  },
  statsToggle: {
    fontSize: 13,
    marginTop: 10,
  },
  statsBox: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#1e1e1e',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#333',
  },
  statsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 10,
  },
  statsRow: {
    marginBottom: 10,
  },
  statsRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  statsRowTitle: {
    flex: 1,
    fontSize: 13,
    color: '#dddddd',
    marginRight: 8,
  },
  statsRowPercent: {
    fontSize: 13,
    color: '#aaaaaa',
  },
  statsBarTrack: {
    height: 6,
    backgroundColor: '#333',
    borderRadius: 3,
    overflow: 'hidden',
  },
  statsBarFill: {
    height: 6,
    borderRadius: 3,
  },
  statsFootnote: {
    fontSize: 11,
    color: '#888',
    marginTop: 2,
  },
  getUrlButton: {
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  getUrlButtonDisabled: {
    backgroundColor: '#A0A0A0',
    opacity: 0.6,
  },
  getUrlButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  getUrlButtonHint: {
    fontSize: 12,
    marginTop: 2,
    opacity: 0.8,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  franchiseContainer: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3a3a3a',
  },
  franchiseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    gap: 10,
  },
  franchiseHeaderExpanded: {
    marginBottom: 10,
  },
  franchiseTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  franchiseToggle: {
    fontSize: 13,
    fontWeight: '600',
  },
  franchiseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderTopWidth: 1,
    borderTopColor: '#3a3a3a',
    gap: 10,
  },
  franchiseNum: {
    fontSize: 13,
    color: '#888',
    minWidth: 22,
    textAlign: 'center',
  },
  franchiseItemBody: {
    flex: 1,
  },
  franchiseItemTitle: {
    fontSize: 14,
  },
  franchiseItemTitleCurrent: {
    color: '#fff',
    fontWeight: '600',
  },
  franchiseYear: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  franchiseRating: {
    fontSize: 13,
    color: '#aaa',
    fontWeight: '600',
  },
  hiddenWebView: {
    width: 0,
    height: 0,
    opacity: 0,
    position: 'absolute',
  },
  downloadButton: {
    marginTop: 12,
    backgroundColor: '#2a2a2a',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  downloadButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  downloadContainer: {
    marginTop: 12,
    padding: 16,
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#444',
    gap: 10,
  },
  downloadLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#444',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  cancelDownloadButton: {
    alignSelf: 'flex-end',
  },
  cancelDownloadText: {
    color: '#ff6b6b',
    fontSize: 13,
  },
});
