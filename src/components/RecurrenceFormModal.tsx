import React, { useRef, useState } from 'react';
import { Button } from 'react-native-paper';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useCarnet } from '../context/CarnetContext';
import type { Recurrence, RecurrenceFrequency, TransactionType } from '../models/types';
import {
  processDueRecurrences,
  saveRecurrence,
} from '../repositories/recurrenceRepository';
import { sendBudgetAlerts } from '../services/notificationService';
import { PAYMENT_METHODS, showErrorAlert } from '../utils/formatters';
import { getTodayIso, parseAmount, parseIsoDate } from '../utils/periods';
import { ChoiceGroup } from './ChoiceGroup';
import { FormField } from './FormField';
import { ModalSheet } from './ModalSheet';

interface RecurrenceFormModalProps {
  db: SQLiteDatabase;
  initial?: Recurrence;
  onClose: () => void;
  onSaved: () => void;
}

export function RecurrenceFormModal({
  db,
  initial,
  onClose,
  onSaved,
}: RecurrenceFormModalProps) {
  const { categories, preferences } = useCarnet();

  const [type, setType] = useState<TransactionType>(initial?.type ?? 'EXPENSE');
  const [categoryId, setCategoryId] = useState<number>(
    initial?.category_id ?? categories.find((cat) => cat.type === type)?.id ?? 0,
  );
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(
    initial?.frequency ?? 'monthly',
  );
  const [title, setTitle] = useState(initial?.title ?? '');
  const [amountText, setAmountText] = useState(
    initial ? (initial.amount / 100).toFixed(2).replace('.', ',') : '',
  );
  const [firstDate, setFirstDate] = useState(initial?.date ?? getTodayIso());
  const [paymentMethod, setPaymentMethod] = useState(
    initial?.payment_method ?? 'Virement',
  );
  const [isSaving, setIsSaving] = useState(false);

  const submitLockRef = useRef(false);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const defaultCategory = categories.find((cat) => cat.type === nextType);
    setCategoryId(defaultCategory?.id ?? 0);
  };

  const handleSave = async () => {
    if (submitLockRef.current) {
      return;
    }

    submitLockRef.current = true;
    setIsSaving(true);

    try {
      const cents = parseAmount(amountText);
      if (!cents) {
        throw new Error('Le montant doit être positif avec au plus deux décimales.');
      }
      if (!title.trim() || !categoryId) {
        throw new Error('Choisissez une catégorie et saisissez un libellé.');
      }
      parseIsoDate(firstDate.trim());

      await saveRecurrence(
        db,
        {
          title: title.trim(),
          amount: cents,
          category_id: categoryId,
          date: firstDate.trim(),
          type,
          payment_method: type === 'EXPENSE' ? paymentMethod : null,
          description: initial?.description ?? null,
        },
        frequency,
        initial?.id,
      );

      onClose();
      const alerts = await processDueRecurrences(db);
      await sendBudgetAlerts(alerts);
      onSaved();
    } catch (error) {
      showErrorAlert(error);
    } finally {
      submitLockRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <ModalSheet
      title={initial ? 'Modifier l’échéance' : 'Nouvelle échéance'}
      onClose={onClose}
    >
      <ChoiceGroup
        label="Type"
        value={type}
        options={[
          { id: 'EXPENSE', label: 'Dépense' },
          { id: 'INCOME', label: 'Revenu' },
        ]}
        onChange={handleTypeChange}
      />

      <FormField label="Libellé" value={title} onChangeText={setTitle} />

      <FormField
        label={`Montant en ${preferences.currency}`}
        value={amountText}
        onChangeText={setAmountText}
        numeric
      />

      <ChoiceGroup
        label="Catégorie"
        value={categoryId}
        options={categories
          .filter((cat) => cat.type === type)
          .map((cat) => ({ id: cat.id, label: cat.name }))}
        onChange={setCategoryId}
      />

      {type === 'EXPENSE' && (
        <ChoiceGroup
          label="Paiement"
          value={paymentMethod}
          options={PAYMENT_METHODS.map((method) => ({ id: method, label: method }))}
          onChange={setPaymentMethod}
        />
      )}

      <FormField
        label="Première date (AAAA-MM-JJ)"
        value={firstDate}
        onChangeText={setFirstDate}
      />

      <ChoiceGroup
        label="Répéter"
        value={frequency}
        options={[
          { id: 'weekly', label: 'Chaque semaine' },
          { id: 'monthly', label: 'Chaque mois' },
        ]}
        onChange={setFrequency}
      />

      <Button
        mode="contained"
        disabled={isSaving}
        loading={isSaving}
        onPress={handleSave}
      >
        Enregistrer l’échéance
      </Button>
    </ModalSheet>
  );
}
