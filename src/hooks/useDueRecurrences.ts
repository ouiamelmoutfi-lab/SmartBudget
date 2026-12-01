import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { processDueRecurrences } from '../repositories/recurrenceRepository';
import { sendBudgetAlerts } from '../services/notificationService';
import { showErrorAlert } from '../utils/formatters';
import { getTodayIso } from '../utils/periods';

export function useDueRecurrences(onProcessed: () => void): void {
  const db = useSQLiteContext();

  useEffect(() => {
    let active = true;
    let isProcessing = false;
    let lastCheckedDay = getTodayIso();

    const checkDueEntries = async () => {
      if (isProcessing) {
        return;
      }
      isProcessing = true;
      try {
        const alerts = await processDueRecurrences(db);
        if (active) {
          onProcessed();
          await sendBudgetAlerts(alerts);
        }
      } catch (error) {
        if (active) {
          showErrorAlert(error);
        }
      } finally {
        isProcessing = false;
      }
    };

    void checkDueEntries();

    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkDueEntries();
      }
    });

    const dayTimer = setInterval(() => {
      const currentDay = getTodayIso();
      if (currentDay !== lastCheckedDay) {
        lastCheckedDay = currentDay;
        void checkDueEntries();
      }
    }, 60000);

    return () => {
      active = false;
      appStateSubscription.remove();
      clearInterval(dayTimer);
    };
  }, [db, onProcessed]);
}
