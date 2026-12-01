import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { ComparisonChart } from '../components/ComparisonChart';
import { EntryFormModal } from '../components/EntryFormModal';
import { EntryRow } from '../components/EntryRow';
import { ScreenHeading, SectionTitle } from '../components/SectionHeader';
import { StatisticsModal } from '../components/StatisticsModal';
import { useCarnet } from '../context/CarnetContext';
import { useAsyncQuery } from '../hooks/useAsyncQuery';
import type { Entry } from '../models/types';
import { listEntries } from '../repositories/transactionRepository';
import { computeStatistics } from '../services/statisticsService';
import { formatAmount, formatCurrentMonthTitle } from '../utils/formatters';
import { getTodayIso } from '../utils/periods';

export function SyntheseScreen() {
  const db = useSQLiteContext();
  const { revision, preferences } = useCarnet();
  const { colors } = useTheme();

  const [editingEntry, setEditingEntry] = useState<Entry | 'new' | null>(null);
  const [showStatistics, setShowStatistics] = useState(false);

  const { data, error } = useAsyncQuery(async () => {
    const [monthlyStats, allEntries] = await Promise.all([
      computeStatistics(db, 'month', getTodayIso()),
      listEntries(db),
    ]);
    return {
      stats: monthlyStats,
      recentEntries: allEntries.slice(0, 5),
    };
  }, [db, revision]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.page}>
        <ScreenHeading title="Carnet Budget" />
        <Text variant="titleMedium" style={styles.monthLabel}>
          {formatCurrentMonthTitle()}
        </Text>

        {!!error && <Text>{error}</Text>}

        {data && (
          <>
            <View
              style={[
                styles.balanceCard,
                {
                  backgroundColor: colors.primaryContainer,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              <Text style={{ color: colors.onPrimaryContainer }}>
                Solde disponible
              </Text>
              <Text
                variant="headlineLarge"
                style={[styles.figure, { color: colors.onPrimaryContainer }]}
              >
                {formatAmount(data.stats.availableBalance, preferences.currency)}
              </Text>
            </View>

            <Button
              mode="contained"
              icon="plus"
              onPress={() => setEditingEntry('new')}
            >
              Ajouter une écriture
            </Button>

            <SectionTitle>Ce mois-ci</SectionTitle>
            <View style={styles.summaryRow}>
              <View style={styles.summaryColumn}>
                <Text>Revenus</Text>
                <Text variant="titleMedium" style={styles.figure}>
                  {formatAmount(data.stats.income, preferences.currency)}
                </Text>
              </View>
              <View style={styles.summaryColumn}>
                <Text>Dépenses</Text>
                <Text variant="titleMedium" style={styles.figure}>
                  {formatAmount(data.stats.expense, preferences.currency)}
                </Text>
              </View>
            </View>

            <View style={styles.summaryRow}>
              <View style={styles.summaryColumn}>
                <Text>Solde du mois</Text>
                <Text variant="titleMedium" style={styles.figure}>
                  {formatAmount(data.stats.balance, preferences.currency)}
                </Text>
              </View>
              <View style={styles.summaryColumn}>
                <Text>Taux d’épargne</Text>
                <Text variant="titleMedium" style={styles.figure}>
                  {data.stats.savingsRate === null
                    ? '—'
                    : `${data.stats.savingsRate.toFixed(1)} %`}
                </Text>
              </View>
            </View>

            <ComparisonChart stats={data.stats} />

            <Button mode="outlined" onPress={() => setShowStatistics(true)}>
              Consulter les statistiques
            </Button>

            <SectionTitle>Dernières écritures</SectionTitle>
            {data.recentEntries.map((entry) => (
              <EntryRow
                key={entry.id}
                item={entry}
                onPress={() => setEditingEntry(entry)}
              />
            ))}
            {!data.recentEntries.length && (
              <Text>Votre première écriture apparaîtra ici.</Text>
            )}
          </>
        )}
      </ScrollView>

      {editingEntry && (
        <EntryFormModal
          entry={editingEntry === 'new' ? undefined : editingEntry}
          onClose={() => setEditingEntry(null)}
        />
      )}

      {showStatistics && (
        <StatisticsModal onClose={() => setShowStatistics(false)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
    gap: 15,
  },
  monthLabel: {
    textTransform: 'capitalize',
  },
  balanceCard: {
    borderLeftWidth: 5,
    padding: 18,
    gap: 5,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryColumn: {
    flex: 1,
    gap: 2,
  },
  figure: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
