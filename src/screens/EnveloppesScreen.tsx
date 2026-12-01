import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, ProgressBar, Text, useTheme } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { ChoiceGroup } from '../components/ChoiceGroup';
import { FormField } from '../components/FormField';
import { ModalSheet } from '../components/ModalSheet';
import { ScreenHeading } from '../components/SectionHeader';
import { useCarnet } from '../context/CarnetContext';
import { useAsyncQuery } from '../hooks/useAsyncQuery';
import type { Budget } from '../models/types';
import {
  deleteBudget,
  listBudgets,
  saveBudget,
} from '../repositories/budgetRepository';
import { sendBudgetAlerts } from '../services/notificationService';
import {
  formatAmount,
  showConfirmAlert,
  showErrorAlert,
} from '../utils/formatters';
import { getTodayIso, parseAmount } from '../utils/periods';

export function EnveloppesScreen() {
  const db = useSQLiteContext();
  const { categories, preferences, refresh, revision } = useCarnet();
  const { colors } = useTheme();

  const [monthText, setMonthText] = useState(getTodayIso().slice(0, 7));
  const [year, month] = monthText.split('-').map(Number);
  const isMonthValid = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthText);

  const { data: budgets, error } = useAsyncQuery(
    async () => (isMonthValid ? listBudgets(db, year, month) : []),
    [db, monthText, revision],
  );

  const [editingBudget, setEditingBudget] = useState<Budget | 'new' | null>(null);
  const [limitText, setLimitText] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const openEditor = (target: Budget | 'new') => {
    setEditingBudget(target);
    setFormError('');
    setLimitText(
      target === 'new' ? '' : (target.amount / 100).toFixed(2).replace('.', ','),
    );
    setCategoryId(target === 'new' ? 0 : (target.category_id ?? 0));
  };

  const handleSave = async () => {
    const cents = parseAmount(limitText);
    if (!cents) {
      setFormError('Saisissez un plafond positif.');
      return;
    }

    setIsSaving(true);
    setFormError('');

    try {
      const alerts = await saveBudget(
        db,
        { year, month, amount: cents, category_id: categoryId || null },
        editingBudget && editingBudget !== 'new' ? editingBudget.id : undefined,
      );
      setEditingBudget(null);
      refresh();
      await sendBudgetAlerts(alerts).catch(showErrorAlert);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Enregistrement impossible.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (budgetId: number) => {
    try {
      await deleteBudget(db, budgetId);
      setEditingBudget(null);
      refresh();
    } catch (err) {
      showErrorAlert(err);
    }
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.page}>
        <ScreenHeading title="Enveloppes" />

        <FormField
          label="Mois (AAAA-MM)"
          value={monthText}
          onChangeText={setMonthText}
        />

        <Button
          mode="contained"
          icon="plus"
          disabled={!isMonthValid}
          onPress={() => openEditor('new')}
        >
          Définir un budget
        </Button>

        {!isMonthValid && <Text>Saisissez un mois entre 01 et 12.</Text>}
        {!!error && <Text>{error}</Text>}
        {isMonthValid && !budgets?.length && (
          <Text>Aucun plafond pour ce mois.</Text>
        )}

        {budgets?.map((budget) => {
          const ratio = budget.spent / budget.amount;
          const percent = Math.round(ratio * 100);
          const barColor =
            percent >= 100
              ? colors.error
              : percent >= 80
                ? '#C67A1E'
                : colors.primary;

          return (
            <View key={budget.id} style={styles.budgetCard}>
              <ScreenHeading
                title={budget.category ?? 'Budget global'}
                action={<Button onPress={() => openEditor(budget)}>Modifier</Button>}
              />
              <ProgressBar
                progress={Math.min(1, ratio)}
                color={barColor}
                style={styles.progressBar}
              />
              <Text>
                Consommé · {formatAmount(budget.spent, preferences.currency)} /{' '}
                {formatAmount(budget.amount, preferences.currency)} ({percent} %)
              </Text>
              <Text style={styles.figure}>
                Disponible · {formatAmount(budget.remaining, preferences.currency)}
              </Text>
            </View>
          );
        })}
      </ScrollView>

      {editingBudget && (
        <ModalSheet
          title="Budget mensuel"
          onClose={() => setEditingBudget(null)}
        >
          <Text variant="labelLarge">Mois sélectionné : {monthText}</Text>

          <FormField
            label={`Plafond en ${preferences.currency}`}
            value={limitText}
            onChangeText={setLimitText}
            numeric
          />

          <ChoiceGroup
            label="Périmètre"
            value={categoryId}
            onChange={setCategoryId}
            options={[
              { id: 0, label: 'Budget global' },
              ...categories
                .filter((cat) => cat.type === 'EXPENSE')
                .map((cat) => ({ id: cat.id, label: cat.name })),
            ]}
          />

          {!!formError && <HelperText type="error">{formError}</HelperText>}

          <Button mode="contained" disabled={isSaving} onPress={handleSave}>
            Enregistrer
          </Button>

          {editingBudget !== 'new' && (
            <Button
              onPress={() =>
                showConfirmAlert(
                  'Supprimer ce budget ?',
                  editingBudget.category ?? 'Budget global',
                  () => {
                    void handleDelete(editingBudget.id);
                  },
                )
              }
            >
              Supprimer
            </Button>
          )}
        </ModalSheet>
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
  budgetCard: {
    gap: 9,
    paddingVertical: 10,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
  },
  figure: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
