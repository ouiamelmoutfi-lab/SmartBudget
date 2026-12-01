import React, { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { CategoryManagerModal } from '../components/CategoryManagerModal';
import { ChoiceGroup } from '../components/ChoiceGroup';
import { FormField } from '../components/FormField';
import { PinSecuritySection } from '../components/PinSecuritySection';
import { RecurrenceFormModal } from '../components/RecurrenceFormModal';
import { ScreenHeading, SectionTitle } from '../components/SectionHeader';
import { useCarnet } from '../context/CarnetContext';
import { useLocalLock } from '../context/LockContext';
import { useAsyncQuery } from '../hooks/useAsyncQuery';
import type { Preferences, Recurrence } from '../models/types';
import { updatePreferences } from '../repositories/preferenceRepository';
import {
  deleteRecurrence,
  listRecurrences,
  processDueRecurrences,
} from '../repositories/recurrenceRepository';
import { restoreBackupJson } from '../services/backupService';
import { exportDocument, pickBackupFile } from '../services/fileExportService';
import { sendBudgetAlerts } from '../services/notificationService';
import {
  CURRENCY_OPTIONS,
  formatAmount,
  showConfirmAlert,
  showErrorAlert,
} from '../utils/formatters';
import { getTodayIso } from '../utils/periods';

export function OutilsScreen() {
  const db = useSQLiteContext();
  const { preferences, refresh, revision } = useCarnet();
  const { waitForUnlock } = useLocalLock();

  const { data: recurrences, error: recurrenceError } = useAsyncQuery(
    () => listRecurrences(db),
    [db, revision],
  );

  const [showCategories, setShowCategories] = useState(false);
  const [editingRule, setEditingRule] = useState<Recurrence | 'new' | null>(null);
  const [reportMonth, setReportMonth] = useState(getTodayIso().slice(0, 7));
  const [isBusy, setIsBusy] = useState(false);

  const actionLockRef = useRef(false);

  const handlePreferenceChange = async (patch: Partial<Preferences>) => {
    try {
      await updatePreferences(db, { ...preferences, ...patch });
      refresh();
    } catch (error) {
      showErrorAlert(error);
    }
  };

  const runSafeAction = async (action: () => Promise<void>) => {
    if (actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    setIsBusy(true);
    try {
      await action();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/cancel|annul/i.test(message)) {
        showErrorAlert(error);
      }
    } finally {
      actionLockRef.current = false;
      setIsBusy(false);
    }
  };

  const handleImportBackup = async () => {
    const selectedFile = await pickBackupFile();
    if (!selectedFile) {
      return;
    }

    await waitForUnlock();

    const confirmed = await new Promise<boolean>((resolve) =>
      Alert.alert(
        'Restaurer la sauvegarde ?',
        `Les données du carnet seront remplacées par celles de ${selectedFile.name}.`,
        [
          { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Restaurer', style: 'destructive', onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      ),
    );

    if (!confirmed) {
      return;
    }

    await waitForUnlock();
    await restoreBackupJson(db, selectedFile.text);
    const alerts = await processDueRecurrences(db);
    await sendBudgetAlerts(alerts);
    refresh();
    Alert.alert('Restauration terminée');
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeading title="Outils" />

        <ChoiceGroup
          label="Apparence"
          value={preferences.theme}
          onChange={(theme) => void handlePreferenceChange({ theme })}
          options={[
            { id: 'light', label: 'Clair' },
            { id: 'dark', label: 'Sombre' },
          ]}
        />

        <ChoiceGroup
          label="Devise d’affichage (sans conversion)"
          value={preferences.currency}
          onChange={(currency) => void handlePreferenceChange({ currency })}
          options={CURRENCY_OPTIONS.map((code) => ({ id: code, label: code }))}
        />

        <Button
          mode="outlined"
          icon="shape-outline"
          onPress={() => setShowCategories(true)}
        >
          Gérer les catégories
        </Button>

        <SectionTitle>Écritures récurrentes</SectionTitle>
        <Text>
          Les échéances arrivées sont inscrites à l’ouverture du carnet ou au
          retour dans l’application.
        </Text>
        {!!recurrenceError && <Text>{recurrenceError}</Text>}

        {recurrences?.map((rule) => (
          <View key={rule.id} style={styles.ruleItem}>
            <Text variant="titleMedium">
              {rule.title} · {formatAmount(rule.amount, preferences.currency)}
            </Text>
            <Text>
              {rule.frequency === 'monthly' ? 'Chaque mois' : 'Chaque semaine'} ·
              Prochaine date {rule.next_date}
            </Text>
            <View style={styles.ruleActions}>
              <Button onPress={() => setEditingRule(rule)}>Modifier</Button>
              <Button
                onPress={() =>
                  showConfirmAlert(
                    'Arrêter la récurrence ?',
                    'Les écritures déjà enregistrées seront conservées.',
                    () => {
                      void runSafeAction(async () => {
                        await deleteRecurrence(db, rule.id);
                        refresh();
                      });
                    },
                  )
                }
              >
                Arrêter
              </Button>
            </View>
          </View>
        ))}

        <Button mode="outlined" onPress={() => setEditingRule('new')}>
          Ajouter une échéance
        </Button>

        <SectionTitle>Rapport financier</SectionTitle>
        <FormField
          label="Mois du rapport (AAAA-MM)"
          value={reportMonth}
          onChangeText={setReportMonth}
        />
        <Button
          mode="outlined"
          icon="file-pdf-box"
          disabled={isBusy}
          onPress={() =>
            void runSafeAction(() => exportDocument(db, 'pdf', reportMonth))
          }
        >
          Exporter le rapport PDF
        </Button>

        <SectionTitle>Données locales</SectionTitle>
        <Button
          mode="outlined"
          icon="file-delimited-outline"
          disabled={isBusy}
          onPress={() =>
            void runSafeAction(() => exportDocument(db, 'csv', reportMonth))
          }
        >
          Exporter les transactions en CSV
        </Button>
        <Button
          mode="outlined"
          icon="content-save-outline"
          disabled={isBusy}
          onPress={() =>
            void runSafeAction(() => exportDocument(db, 'backup', reportMonth))
          }
        >
          Sauvegarder le carnet
        </Button>
        <Button
          icon="restore"
          disabled={isBusy}
          onPress={() => void runSafeAction(handleImportBackup)}
        >
          Restaurer une sauvegarde
        </Button>

        <SectionTitle>Sécurité</SectionTitle>
        <PinSecuritySection />
      </ScrollView>

      {showCategories && (
        <CategoryManagerModal onClose={() => setShowCategories(false)} />
      )}

      {editingRule && (
        <RecurrenceFormModal
          db={db}
          initial={editingRule === 'new' ? undefined : editingRule}
          onClose={() => setEditingRule(null)}
          onSaved={refresh}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
    gap: 14,
  },
  ruleItem: {
    gap: 3,
    paddingVertical: 4,
  },
  ruleActions: {
    flexDirection: 'row',
    gap: 8,
  },
});
