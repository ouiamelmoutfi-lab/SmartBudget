import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { BarChart } from 'react-native-gifted-charts';
import { useCarnet } from '../context/CarnetContext';
import type { Statistics } from '../models/types';
import { formatAmount } from '../utils/formatters';

interface ComparisonChartProps {
  stats: Statistics;
}

export function ComparisonChart({ stats }: ComparisonChartProps) {
  const { colors } = useTheme();
  const { preferences } = useCarnet();
  const [selectedDetail, setSelectedDetail] = useState('');

  const bars = [
    { value: stats.income / 100, label: 'Revenus', frontColor: colors.primary },
    { value: stats.expense / 100, label: 'Dépenses', frontColor: colors.tertiary },
  ];

  const maxValue = Math.max(
    3,
    Math.ceil(Math.max(stats.income, stats.expense) / 300) * 3,
  );

  return (
    <View style={styles.container}>
      <BarChart
        data={bars}
        height={118}
        width={220}
        barWidth={38}
        spacing={52}
        noOfSections={3}
        maxValue={maxValue}
        yAxisLabelWidth={52}
        yAxisTextStyle={{ color: colors.onSurfaceVariant }}
        xAxisLabelTextStyle={{ color: colors.onSurface }}
        onPress={(item: { label: string; value: number }) =>
          setSelectedDetail(
            `${item.label} · ${formatAmount(Math.round(item.value * 100), preferences.currency)}`,
          )
        }
      />
      {!!selectedDetail && <Text style={styles.detailText}>{selectedDetail}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  detailText: {
    fontWeight: '600',
  },
});
