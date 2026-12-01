import { Alert, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { BudgetAlert } from '../models/types';

const BUDGET_CHANNEL_ID = 'budgets';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function formatAlertLine(alert: BudgetAlert): string {
  const monthLabel = String(alert.month).padStart(2, '0');
  return `${alert.name} · ${alert.threshold} % du budget de ${monthLabel}/${alert.year}.`;
}

export async function sendBudgetAlerts(alerts: BudgetAlert[]): Promise<void> {
  if (!alerts.length) {
    return;
  }

  let deliveredCount = 0;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(BUDGET_CHANNEL_ID, {
        name: 'Seuils budgétaires',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let permissions = await Notifications.getPermissionsAsync();
    if (!permissions.granted && permissions.canAskAgain) {
      permissions = await Notifications.requestPermissionsAsync();
    }

    if (!permissions.granted) {
      Alert.alert('Seuil budgétaire atteint', alerts.map(formatAlertLine).join('\n'));
      return;
    }

    for (const alert of alerts) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Seuil budgétaire atteint',
          body: formatAlertLine(alert),
        },
        trigger: Platform.OS === 'android' ? { channelId: BUDGET_CHANNEL_ID } : null,
      });
      deliveredCount += 1;
    }
  } catch {
    const remaining = alerts.slice(deliveredCount);
    Alert.alert('Seuil budgétaire atteint', remaining.map(formatAlertLine).join('\n'));
  }
}
