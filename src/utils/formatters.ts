import { Alert } from 'react-native';

export const PAYMENT_METHODS = ['Espèces', 'Carte', 'Virement'] as const;

export const CURRENCY_OPTIONS = ['MAD', 'EUR', 'USD'] as const;

export function formatAmount(cents: number, currency: string): string {
  const formatted = (cents / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
}

export function formatShortDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatCurrentMonthTitle(): string {
  return new Date().toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });
}

export function showErrorAlert(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Action impossible.';
  Alert.alert('Carnet Budget', message);
}

export function showConfirmAlert(
  title: string,
  message: string,
  onConfirm: () => void,
): void {
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Confirmer', style: 'destructive', onPress: onConfirm },
  ]);
}
