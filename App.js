import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { TimerProvider } from './src/context/TimerContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { SearchScreen } from './src/screens/SearchScreen';
import { NewReleasesScreen } from './src/screens/NewReleasesScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { DownloadsScreen } from './src/screens/DownloadsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { BlacklistScreen } from './src/screens/BlacklistScreen';
import { WatchedScreen } from './src/screens/WatchedScreen';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { OfflinePlayerScreen } from './src/screens/OfflinePlayerScreen';
import { DebugWebViewScreen } from './src/screens/DebugWebViewScreen';
import { PersonScreen } from './src/screens/PersonScreen';
import { loadMirrorSetting } from './src/services/mirrorService';
import { loadHidePremium } from './src/services/premiumSetting';

/**
 * @typedef {import('./src/types/navigation').RootStackParamList} RootStackParamList
 * @typedef {import('./src/types/navigation').MainTabParamList} MainTabParamList
 */

// Выбранное зеркало нужно до первых запросов к rezka — читаем его сразу при старте.
loadMirrorSetting();
loadHidePremium();

/** @type {import('@react-navigation/bottom-tabs').createBottomTabNavigator<MainTabParamList>} */
const Tab = createBottomTabNavigator();

/** @type {import('@react-navigation/native-stack').createNativeStackNavigator<RootStackParamList>} */
const Stack = createNativeStackNavigator();

function MainTabs() {
  const { accent } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#1a1a1a',
          borderTopColor: '#2a2a2a',
          borderTopWidth: 1,
        },
        tabBarActiveTintColor: accent,
        tabBarInactiveTintColor: '#666',
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Search') {
            iconName = focused ? 'search' : 'search-outline';
          } else if (route.name === 'NewReleases') {
            iconName = focused ? 'flame' : 'flame-outline';
          } else if (route.name === 'History') {
            iconName = focused ? 'time' : 'time-outline';
          } else if (route.name === 'Downloads') {
            iconName = focused ? 'download' : 'download-outline';
          } else if (route.name === 'Settings') {
            iconName = focused ? 'settings' : 'settings-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarLabel:
          route.name === 'Search'
            ? 'Поиск'
            : route.name === 'NewReleases'
              ? 'Новинки'
              : route.name === 'History'
                ? 'История'
                : route.name === 'Downloads'
                  ? 'Загрузки'
                  : 'Настройки',
      })}
    >
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="NewReleases" component={NewReleasesScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Downloads" component={DownloadsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

function AppContent() {
  const { accent } = useTheme();
  const navTheme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: accent } };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: '#1a1a1a' },
          headerTintColor: '#fff',
          headerTitleStyle: { color: '#fff' },
        }}
      >
        <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen
          name="Player"
          component={PlayerScreen}
          options={{
            title: 'Плеер',
            headerBackTitle: 'Назад',
          }}
        />
        <Stack.Screen
          name="OfflinePlayer"
          component={OfflinePlayerScreen}
          options={({ route }) => ({
            title: route.params.title,
            headerBackTitle: 'Назад',
          })}
        />
        <Stack.Screen
          name="Person"
          component={PersonScreen}
          options={({ route }) => ({
            title: route.params.person.name,
            headerBackTitle: 'Назад',
          })}
        />
        <Stack.Screen
          name="DebugWebView"
          component={DebugWebViewScreen}
          options={{ title: 'Отладка WebView', headerBackTitle: 'Назад' }}
        />
        <Stack.Screen
          name="Blacklist"
          component={BlacklistScreen}
          options={{ title: 'Чёрный список', headerBackTitle: 'Назад' }}
        />
        <Stack.Screen
          name="Watched"
          component={WatchedScreen}
          options={{ title: 'Просмотрено', headerBackTitle: 'Назад' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <TimerProvider>
          <AppContent />
        </TimerProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
