import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useTheme } from 'react-native-paper';
import { useCarnet } from '../context/CarnetContext';
import { useDueRecurrences } from '../hooks/useDueRecurrences';
import { EnveloppesScreen } from '../screens/EnveloppesScreen';
import { JournalScreen } from '../screens/JournalScreen';
import { OutilsScreen } from '../screens/OutilsScreen';
import { SyntheseScreen } from '../screens/SyntheseScreen';

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  Synthèse: 'chart-arc',
  Journal: 'format-list-bulleted',
  Enveloppes: 'wallet-outline',
  Outils: 'tune-variant',
};

export function AppNavigator() {
  const { preferences, refresh } = useCarnet();
  const { colors } = useTheme();
  const isDark = preferences.theme === 'dark';
  const navBaseTheme = isDark ? DarkTheme : DefaultTheme;

  useDueRecurrences(refresh);

  return (
    <NavigationContainer
      theme={{
        ...navBaseTheme,
        colors: {
          ...navBaseTheme.colors,
          background: colors.background,
          card: colors.surface,
          text: colors.onSurface,
          primary: colors.primary,
          border: colors.outlineVariant,
        },
      }}
    >
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.onSurfaceVariant,
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name={TAB_ICONS[route.name]}
              color={color}
              size={size}
            />
          ),
        })}
      >
        <Tab.Screen name="Synthèse" component={SyntheseScreen} />
        <Tab.Screen name="Journal" component={JournalScreen} />
        <Tab.Screen name="Enveloppes" component={EnveloppesScreen} />
        <Tab.Screen name="Outils" component={OutilsScreen} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
