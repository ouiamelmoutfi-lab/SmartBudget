import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  HelperText,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytesAsync } from 'expo-crypto';

const PIN_STORAGE_KEY = 'budget.local.pin';
const LOCKOUT_DURATION_MS = 60000;
const MAX_FAILED_ATTEMPTS = 5;

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

interface StoredCredential {
  salt: string;
  verifier: string;
  failures: number;
  until: number;
  biometricEnabled?: boolean;
}

export interface LockContextValue {
  enabled: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  waitForUnlock: () => Promise<void>;
  configurePin: (pin: string, enableBiometric?: boolean) => Promise<void>;
  disablePin: (pin: string) => Promise<void>;
  setBiometricPreference: (enable: boolean) => Promise<void>;
}

const LockContext = createContext<LockContextValue>({
  enabled: false,
  biometricAvailable: false,
  biometricEnabled: false,
  waitForUnlock: async () => {},
  configurePin: async () => {},
  disablePin: async () => {},
  setBiometricPreference: async () => {},
});

export function useLocalLock(): LockContextValue {
  return useContext(LockContext);
}

async function readCredential(): Promise<StoredCredential | null> {
  const raw = await SecureStore.getItemAsync(PIN_STORAGE_KEY, SECURE_STORE_OPTIONS);
  return raw ? (JSON.parse(raw) as StoredCredential) : null;
}

async function writeCredential(credential: StoredCredential): Promise<void> {
  await SecureStore.setItemAsync(
    PIN_STORAGE_KEY,
    JSON.stringify(credential),
    SECURE_STORE_OPTIONS,
  );
}

async function hashPin(salt: string, pin: string): Promise<string> {
  return digestStringAsync(CryptoDigestAlgorithm.SHA256, salt + pin);
}

// Vérifie le code PIN saisi contre l'empreinte SHA-256 salée stockée dans SecureStore (blocage 1 min après 5 échecs).
async function verifyPinCredential(pin: string): Promise<StoredCredential> {
  const entry = await readCredential();
  if (!entry) {
    throw new Error('Aucun code configuré.');
  }

  if (Date.now() < entry.until) {
    throw new Error('Patientez une minute avant de réessayer.');
  }

  const candidateHash = await hashPin(entry.salt, pin);
  if (candidateHash !== entry.verifier) {
    const failures = entry.failures + 1;
    const until = failures >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0;
    await writeCredential({ ...entry, failures, until });
    throw new Error('Code incorrect.');
  }

  const resetEntry: StoredCredential = { ...entry, failures: 0, until: 0 };
  await writeCredential(resetEntry);
  return resetEntry;
}

async function checkBiometricAvailability(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return false;
    }
    return await LocalAuthentication.isEnrolledAsync();
  } catch {
    return false;
  }
}

export function PinInputField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  label: string;
}) {
  return (
    <TextInput
      mode="outlined"
      label={label}
      value={value}
      onChangeText={(text) => onChange(text.replace(/\D/g, ''))}
      secureTextEntry
      keyboardType="number-pad"
      autoComplete="off"
      maxLength={6}
    />
  );
}

export function LockGate({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(true);
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');

  const busyRef = useRef(false);
  const biometricPromptOpenRef = useRef(false);
  const autoPromptedForCycleRef = useRef(false);
  const lockStateRef = useRef(true);
  const unlockWaitersRef = useRef<(() => void)[]>([]);

  const updateLockedState = useCallback((isLocked: boolean) => {
    lockStateRef.current = isLocked;
    setLocked(isLocked);
    if (isLocked) {
      autoPromptedForCycleRef.current = false;
    } else {
      unlockWaitersRef.current.splice(0).forEach((resolve) => resolve());
    }
  }, []);

  const loadProtectionState = useCallback(async () => {
    try {
      setError('');
      const [credential, hasBiometrics] = await Promise.all([
        readCredential(),
        checkBiometricAvailability(),
      ]);
      const isProtected = Boolean(credential);
      setBiometricAvailable(hasBiometrics);
      setEnabled(isProtected);
      setBiometricEnabled(Boolean(credential?.biometricEnabled) && hasBiometrics);
      updateLockedState(isProtected);
      setReady(true);
    } catch {
      setError('Impossible de lire la protection locale.');
    }
  }, [updateLockedState]);

  useEffect(() => {
    void loadProtectionState();
  }, [loadProtectionState]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (biometricPromptOpenRef.current) {
        return;
      }
      if (nextState !== 'active' && enabled) {
        updateLockedState(true);
        setPin('');
        setError('');
      }
    });
    return () => subscription.remove();
  }, [enabled, updateLockedState]);

  const handleBiometricUnlock = useCallback(async () => {
    if (busyRef.current || !biometricAvailable || !biometricEnabled) {
      return;
    }
    busyRef.current = true;
    biometricPromptOpenRef.current = true;
    setError('');

    try {
      const entry = await readCredential();
      if (!entry) {
        updateLockedState(false);
        return;
      }
      if (Date.now() < entry.until) {
        setError('Patientez une minute avant de réessayer.');
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Déverrouiller Carnet Budget',
        cancelLabel: 'Utiliser le code PIN',
        disableDeviceFallback: true,
      });

      if (result.success) {
        await writeCredential({ ...entry, failures: 0, until: 0 });
        setPin('');
        setError('');
        updateLockedState(false);
      } else if (result.error !== 'user_cancel' && result.error !== 'system_cancel') {
        setError('Authentification biométrique refusée. Saisissez votre code PIN.');
      }
    } catch {
      setError('Biométrie indisponible. Saisissez votre code PIN.');
    } finally {
      biometricPromptOpenRef.current = false;
      busyRef.current = false;
    }
  }, [biometricAvailable, biometricEnabled, updateLockedState]);

  useEffect(() => {
    if (
      ready &&
      locked &&
      biometricAvailable &&
      biometricEnabled &&
      !autoPromptedForCycleRef.current
    ) {
      autoPromptedForCycleRef.current = true;
      void handleBiometricUnlock();
    }
  }, [ready, locked, biometricAvailable, biometricEnabled, handleBiometricUnlock]);

  const handlePinUnlock = async () => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    try {
      await verifyPinCredential(pin);
      setPin('');
      setError('');
      updateLockedState(AppState.currentState !== 'active');
    } catch (err) {
      setPin('');
      setError(err instanceof Error ? err.message : 'Vérification impossible.');
    } finally {
      busyRef.current = false;
    }
  };

  if (!ready || locked) {
    return (
      <View style={[styles.lockContainer, { backgroundColor: theme.colors.background }]}>
        <Text variant="headlineMedium" style={styles.lockTitle}>
          Déverrouiller le budget
        </Text>
        {ready && <PinInputField label="Code PIN" value={pin} onChange={setPin} />}
        {!!error && <HelperText type="error">{error}</HelperText>}
        {ready ? (
          <>
            <Button
              mode="contained"
              onPress={handlePinUnlock}
              disabled={pin.length !== 6}
            >
              Déverrouiller
            </Button>
            {biometricAvailable && biometricEnabled && (
              <Button
                mode="outlined"
                icon="fingerprint"
                onPress={handleBiometricUnlock}
              >
                Déverrouiller par biométrie
              </Button>
            )}
          </>
        ) : error ? (
          <Button onPress={loadProtectionState}>Réessayer</Button>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const contextValue: LockContextValue = {
    enabled,
    biometricAvailable,
    biometricEnabled,
    waitForUnlock: () =>
      lockStateRef.current
        ? new Promise<void>((resolve) => unlockWaitersRef.current.push(resolve))
        : Promise.resolve(),
    configurePin: async (value: string, enableBiometric?: boolean) => {
      if (!/^\d{6}$/.test(value)) {
        throw new Error('Choisissez six chiffres.');
      }
      const randomBytes = await getRandomBytesAsync(16);
      const salt = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      const verifier = await hashPin(salt, value);
      const allowBiometric = biometricAvailable && Boolean(enableBiometric);
      await writeCredential({
        salt,
        verifier,
        failures: 0,
        until: 0,
        biometricEnabled: allowBiometric,
      });
      setEnabled(true);
      setBiometricEnabled(allowBiometric);
    },
    disablePin: async (value: string) => {
      await verifyPinCredential(value);
      await SecureStore.deleteItemAsync(PIN_STORAGE_KEY, SECURE_STORE_OPTIONS);
      setEnabled(false);
      setBiometricEnabled(false);
    },
    setBiometricPreference: async (enable: boolean) => {
      const entry = await readCredential();
      if (!entry) {
        throw new Error('Activez d’abord le code PIN.');
      }
      const nextValue = enable && biometricAvailable;
      await writeCredential({ ...entry, biometricEnabled: nextValue });
      setBiometricEnabled(nextValue);
    },
  };

  return <LockContext.Provider value={contextValue}>{children}</LockContext.Provider>;
}

const styles = StyleSheet.create({
  lockContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 28,
    gap: 14,
  },
  lockTitle: {
    fontWeight: '700',
  },
});
