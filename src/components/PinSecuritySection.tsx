import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Switch, Text } from 'react-native-paper';
import { PinInputField, useLocalLock } from '../context/LockContext';

export function PinSecuritySection() {
  const {
    enabled,
    biometricAvailable,
    biometricEnabled,
    configurePin,
    disablePin,
    setBiometricPreference,
  } = useLocalLock();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [wantBiometric, setWantBiometric] = useState(biometricAvailable);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const pendingRef = useRef(false);

  const handleSubmit = async () => {
    if (pendingRef.current) {
      return;
    }

    setMessage('');
    if (!enabled && pin !== confirmPin) {
      setMessage('Les deux codes diffèrent.');
      return;
    }

    pendingRef.current = true;
    setIsBusy(true);

    try {
      if (enabled) {
        await disablePin(pin);
      } else {
        await configurePin(pin, wantBiometric);
      }
      setPin('');
      setConfirmPin('');
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Modification impossible.',
      );
    } finally {
      pendingRef.current = false;
      setIsBusy(false);
    }
  };

  const handleBiometricToggle = async (nextValue: boolean) => {
    if (!enabled) {
      setWantBiometric(nextValue);
      return;
    }
    setMessage('');
    try {
      await setBiometricPreference(nextValue);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Modification impossible.',
      );
    }
  };

  const canSubmit =
    !isBusy && pin.length === 6 && (enabled || confirmPin.length === 6);

  return (
    <View style={styles.container}>
      <Text variant="titleMedium">Verrouillage local</Text>
      <Text>
        {enabled
          ? 'Le code PIN est demandé à l’ouverture et au retour dans l’application.'
          : 'Un code PIN à six chiffres peut protéger l’accès depuis ce téléphone.'}
      </Text>

      <PinInputField
        label={enabled ? 'Code actuel' : 'Nouveau code PIN'}
        value={pin}
        onChange={setPin}
      />

      {!enabled && (
        <PinInputField
          label="Confirmer le code"
          value={confirmPin}
          onChange={setConfirmPin}
        />
      )}

      {biometricAvailable && (
        <View style={styles.biometricRow}>
          <Text style={styles.biometricLabel}>
            Autoriser le déverrouillage biométrique
          </Text>
          <Switch
            value={enabled ? biometricEnabled : wantBiometric}
            onValueChange={(value) => void handleBiometricToggle(value)}
          />
        </View>
      )}

      {!!message && <HelperText type="error">{message}</HelperText>}

      <Button mode="outlined" disabled={!canSubmit} onPress={handleSubmit}>
        {enabled ? 'Désactiver le code' : 'Activer le code'}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  biometricLabel: {
    flex: 1,
  },
});
