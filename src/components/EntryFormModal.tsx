import React, { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, HelperText } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { useCarnet } from '../context/CarnetContext';
import type { Entry, TransactionType } from '../models/types';
import { deleteEntry, saveEntry } from '../repositories/transactionRepository';
import { sendBudgetAlerts } from '../services/notificationService';
import {
  PAYMENT_METHODS,
  showConfirmAlert,
  showErrorAlert,
} from '../utils/formatters';
import { getTodayIso, parseAmount } from '../utils/periods';
import { ChoiceGroup } from './ChoiceGroup';
import { FormField } from './FormField';
import { ModalSheet } from './ModalSheet';

const TRANSACTION_TYPES: { id: TransactionType; label: string }[] = [
  { id: 'EXPENSE', label: 'Dépense' },
  { id: 'INCOME', label: 'Revenu' },
];

interface EntryFormModalProps {
  entry?: Entry;
  onClose: () => void;
}

export function EntryFormModal({ entry, onClose }: EntryFormModalProps) {
  const db = useSQLiteContext();
  const { categories, refresh, preferences } = useCarnet();

  const [type, setType] = useState<TransactionType>(entry?.type ?? 'EXPENSE');
  const [categoryId, setCategoryId] = useState<number>(
    entry?.category_id ?? categories.find((cat) => cat.type === type)?.id ?? 0,
  );
  const [title, setTitle] = useState(entry?.title ?? '');
  const [amountText, setAmountText] = useState(
    entry ? (entry.amount / 100).toFixed(2).replace('.', ',') : '',
  );
  const [date, setDate] = useState(entry?.date ?? getTodayIso());
  const [description, setDescription] = useState(entry?.description ?? '');
  const [paymentMethod, setPaymentMethod] = useState(
    entry?.payment_method ?? PAYMENT_METHODS[0],
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submitLockRef = useRef(false);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const firstMatching = categories.find((cat) => cat.type === nextType);
    setCategoryId(firstMatching?.id ?? 0);
  };

  const handleSubmit = async () => {
    if (submitLockRef.current) {
      return;
    }

    const cents = parseAmount(amountText);
    if (!title.trim() || !cents || !categoryId) {
      setErrorMessage('Renseignez le libellé, un montant positif et une catégorie.');
      return;
    }

    submitLockRef.current = true;
    setIsSaving(true);
    setErrorMessage('');

    try {
      const alerts = await saveEntry(
        db,
        {
          title: title.trim(),
          amount: cents,
          type,
          category_id: categoryId,
          date: date.trim(),
          description: description.trim() || null,
          payment_method: paymentMethod,
        },
        entry?.id,
      );
      refresh();
      onClose();
      await sendBudgetAlerts(alerts).catch(showErrorAlert);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Opération impossible.');
    } finally {
      submitLockRef.current = false;
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!entry) {
      return;
    }
    try {
      await deleteEntry(db, entry.id);
      refresh();
      onClose();
    } catch (error) {
      showErrorAlert(error);
    }
  };

  const filteredCategoryOptions = categories
    .filter((cat) => cat.type === type)
    .map((cat) => ({ id: cat.id, label: cat.name }));

  return (
    <ModalSheet
      title={entry ? 'Modifier l’écriture' : 'Nouvelle écriture'}
      onClose={onClose}
    >
      <ChoiceGroup
        label="Type"
        options={TRANSACTION_TYPES}
        value={type}
        onChange={handleTypeChange}
      />

      <FormField
        label={`Montant en ${preferences.currency}`}
        value={amountText}
        onChangeText={setAmountText}
        numeric
      />

      <FormField label="Libellé" value={title} onChangeText={setTitle} />

      <FormField label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} />

      <ChoiceGroup
        label="Catégorie"
        value={categoryId}
        onChange={setCategoryId}
        options={filteredCategoryOptions}
      />

      <ChoiceGroup
        label="Mode de paiement"
        value={paymentMethod}
        onChange={setPaymentMethod}
        options={PAYMENT_METHODS.map((method) => ({ id: method, label: method }))}
      />

      <FormField
        label="Description (facultatif)"
        value={description}
        onChangeText={setDescription}
        multiline
      />

      {!!errorMessage && (
        <HelperText type="error" style={styles.errorText}>
          {errorMessage}
        </HelperText>
      )}

      <Button
        mode="contained"
        loading={isSaving}
        disabled={isSaving}
        onPress={handleSubmit}
      >
        Enregistrer
      </Button>

      {entry && (
        <Button
          disabled={isSaving}
          onPress={() =>
            showConfirmAlert('Supprimer cette écriture ?', entry.title, () => {
              void handleDelete();
            })
          }
        >
          Supprimer l’écriture
        </Button>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  errorText: {
    fontSize: 13,
  },
});
