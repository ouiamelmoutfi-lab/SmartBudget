import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Divider, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useCarnet } from '../context/CarnetContext';
import type { Entry } from '../models/types';
import { formatAmount, formatShortDate } from '../utils/formatters';

interface EntryRowProps {
  item: Entry;
  onPress: () => void;
}

export function EntryRow({ item, onPress }: EntryRowProps) {
  const { preferences } = useCarnet();
  const sign = item.type === 'EXPENSE' ? '−' : '+';
  const iconName = item.icon as keyof typeof MaterialCommunityIcons.glyphMap;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Modifier ${item.title}`}
      onPress={onPress}
    >
      <View style={styles.row}>
        <View style={[styles.iconBadge, { backgroundColor: `${item.color}1F` }]}>
          <MaterialCommunityIcons name={iconName} color={item.color} size={21} />
        </View>
        <View style={styles.details}>
          <Text variant="titleMedium">{item.title}</Text>
          <Text variant="bodySmall" style={styles.meta}>
            {formatShortDate(item.date)} · {item.category}
            {item.payment_method ? ` · ${item.payment_method}` : ''}
          </Text>
        </View>
        <Text style={styles.amount}>
          {sign}
          {formatAmount(item.amount, preferences.currency)}
        </Text>
      </View>
      <Divider />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: {
    flex: 1,
    gap: 3,
  },
  meta: {
    opacity: 0.78,
  },
  amount: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
