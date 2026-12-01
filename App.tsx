import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Button,
  MD3DarkTheme,
  MD3LightTheme,
  PaperProvider,
  Text,
} from 'react-native-paper';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { CarnetContext } from './src/context/CarnetContext';
import { LockGate } from './src/context/LockContext';
import { initializeDatabase } from './src/database/database';
import { useAsyncQuery } from './src/hooks/useAsyncQuery';
import { AppNavigator } from './src/navigation/AppNavigator';
import { listCategories } from './src/repositories/categoryRepository';
import { getPreferences } from './src/repositories/preferenceRepository';

function buildCarnetTheme(isDark: boolean) {
  const base = isDark ? MD3DarkTheme : MD3LightTheme;
  return {
    ...base,
    roundness: 2,
    colors: {
      ...base.colors,
      primary: isDark ? '#FFADC5' : '#802442',
      onPrimary: isDark ? '#4F112C' : '#FFFFFF',
      primaryContainer: isDark ? '#4D2134' : '#F6DFE7',
      onPrimaryContainer: isDark ? '#FFDFE9' : '#491326',
      secondaryContainer: isDark ? '#453540' : '#ECDDE3',
      onSecondaryContainer: isDark ? '#FFE9F2' : '#432632',
      background: isDark ? '#171318' : '#FBFAFB',
      surface: isDark ? '#201A20' : '#FFFFFF',
      tertiary: isDark ? '#88C8D1' : '#256575',
    },
  };
}

function CarnetAppContent() {
  const db = useSQLiteContext();
  const [revision, setRevision] = useState(0);

  const refresh = useCallback(() => {
    setRevision((current) => current + 1);
  }, []);

  const { data, error } = useAsyncQuery(async () => {
    const [preferences, categories] = await Promise.all([
      getPreferences(db),
      listCategories(db),
    ]);
    return { preferences, categories };
  }, [db, revision]);

  if (error) {
    return (
      <View style={styles.errorContainer}>
        <Text>{error}</Text>
        <Button onPress={refresh}>Réessayer</Button>
      </View>
    );
  }

  if (!data) {
    return <ActivityIndicator style={styles.loader} />;
  }

  const isDark = data.preferences.theme === 'dark';
  const paperTheme = buildCarnetTheme(isDark);

  return (
    <CarnetContext.Provider value={{ ...data, revision, refresh }}>
      <PaperProvider theme={paperTheme}>
        <SafeAreaView
          edges={['top', 'left', 'right']}
          style={[styles.safeArea, { backgroundColor: paperTheme.colors.background }]}
        >
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <LockGate>
            <AppNavigator />
          </LockGate>
        </SafeAreaView>
      </PaperProvider>
    </CarnetContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName="carnet-budget.db" onInit={initializeDatabase}>
        <CarnetAppContent />
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  loader: {
    flex: 1,
  },
  errorContainer: {
    padding: 24,
    gap: 12,
  },
});
