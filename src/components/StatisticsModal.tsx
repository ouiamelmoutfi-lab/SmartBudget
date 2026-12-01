import React, { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { LineChart, PieChart } from 'react-native-gifted-charts';
import { useCarnet } from '../context/CarnetContext';
import { useAsyncQuery } from '../hooks/useAsyncQuery';
import type { StatisticsPeriod } from '../models/types';
import { computeStatistics } from '../services/statisticsService';
import { formatAmount } from '../utils/formatters';
import { getTodayIso } from '../utils/periods';
import { ChoiceGroup } from './ChoiceGroup';
import { ComparisonChart } from './ComparisonChart';
import { FormField } from './FormField';
import { ModalSheet } from './ModalSheet';
import { SectionTitle } from './SectionHeader';

const PERIOD_OPTIONS: { id: StatisticsPeriod; label: string }[] = [
  { id: 'day', label: 'Jour' },
  { id: 'week', label: 'Semaine' },
  { id: 'month', label: 'Mois' },
  { id: 'year', label: 'Année' },
];

interface StatisticsModalProps {
  onClose: () => void;
}

export function StatisticsModal({ onClose }: StatisticsModalProps) {
  const db = useSQLiteContext();
  const { preferences, revision } = useCarnet();
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const [period, setPeriod] = useState<StatisticsPeriod>('month');
  const [anchorDate, setAnchorDate] = useState(getTodayIso());
  const [selectedPoint, setSelectedPoint] = useState('');

  const { data: stats, error } = useAsyncQuery(
    () => computeStatistics(db, period, anchorDate),
    [db, period, anchorDate, revision],
  );

  const chartWidth = Math.max(180, windowWidth - 115);
  const hasNegativeBalance = stats?.series.some((point) => point.balance < 0) ?? false;

  return (
    <ModalSheet title="Analyse" onClose={onClose}>
      <ChoiceGroup
        label="Période"
        value={period}
        onChange={(nextPeriod) => {
          setPeriod(nextPeriod);
          setSelectedPoint('');
        }}
        options={PERIOD_OPTIONS}
      />

      <FormField
        label="Date de référence (AAAA-MM-JJ)"
        value={anchorDate}
        onChangeText={(nextDate) => {
          setAnchorDate(nextDate);
          setSelectedPoint('');
        }}
      />

      {error ? (
        <Text>{error}</Text>
      ) : (
        stats && (
          <>
            <Text variant="labelLarge">
              {stats.from} — {stats.to}
            </Text>

            <SectionTitle>Revenus et dépenses</SectionTitle>
            <ComparisonChart key={period + anchorDate} stats={stats} />
            <View style={styles.metricsList}>
              <Text>Revenus · {formatAmount(stats.income, preferences.currency)}</Text>
              <Text>Dépenses · {formatAmount(stats.expense, preferences.currency)}</Text>
              <Text>Solde de la période · {formatAmount(stats.balance, preferences.currency)}</Text>
              <Text>
                Moyenne par jour · {formatAmount(stats.dailyAverage, preferences.currency)}
              </Text>
              <Text>
                Taux d’épargne ·{' '}
                {stats.savingsRate === null ? '—' : `${stats.savingsRate.toFixed(1)} %`}
              </Text>
            </View>

            <SectionTitle>Dépenses par catégorie</SectionTitle>
            {stats.breakdown.length > 0 ? (
              <View style={styles.pieSection}>
                <PieChart
                  radius={90}
                  data={stats.breakdown.map((row) => ({
                    value: row.amount,
                    color: row.color,
                    onPress: () =>
                      setSelectedPoint(
                        `${row.name} · ${formatAmount(row.amount, preferences.currency)}`,
                      ),
                  }))}
                />
                {stats.breakdown.map((row) => (
                  <View key={row.name} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: row.color }]} />
                    <Text>
                      {row.name} · {formatAmount(row.amount, preferences.currency)}
                    </Text>
                  </View>
                ))}
                <Text style={styles.highlightText}>
                  Première catégorie · {stats.topCategory}
                </Text>
              </View>
            ) : (
              <Text>Aucune dépense sur cette période.</Text>
            )}

            <SectionTitle>Évolution du solde</SectionTitle>
            {stats.series.length > 0 && (
              <LineChart
                height={150}
                width={chartWidth}
                noOfSections={3}
                noOfSectionsBelowXAxis={hasNegativeBalance ? 2 : 0}
                data={stats.series.map((row, index) => ({
                  value: row.balance / 100,
                  label:
                    index === 0 || index === stats.series.length - 1 ? row.label : '',
                  onPress: () =>
                    setSelectedPoint(
                      `${row.date} · ${formatAmount(row.balance, preferences.currency)}`,
                    ),
                }))}
                spacing={Math.max(
                  15,
                  (chartWidth - 24) / Math.max(1, stats.series.length - 1),
                )}
                color={colors.primary}
                dataPointsColor={colors.primary}
                xAxisLabelTextStyle={{ color: colors.onSurface, fontSize: 10 }}
                yAxisTextStyle={{ color: colors.onSurfaceVariant, fontSize: 10 }}
              />
            )}

            {!!selectedPoint && (
              <Text style={styles.highlightText}>{selectedPoint}</Text>
            )}
          </>
        )
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  metricsList: {
    gap: 5,
  },
  pieSection: {
    gap: 8,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  highlightText: {
    fontWeight: '600',
  },
});
