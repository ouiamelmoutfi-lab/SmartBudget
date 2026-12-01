import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, List } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { useCarnet } from '../context/CarnetContext';
import type { Category, TransactionType } from '../models/types';
import { deleteCategory, saveCategory } from '../repositories/categoryRepository';
import { sendBudgetAlerts } from '../services/notificationService';
import { showConfirmAlert, showErrorAlert } from '../utils/formatters';
import { ChoiceGroup } from './ChoiceGroup';
import { FormField } from './FormField';
import { ModalSheet } from './ModalSheet';
import { SectionTitle } from './SectionHeader';

const COLOR_PALETTE = [
  '#923653',
  '#255E73',
  '#A35426',
  '#326657',
  '#63579C',
  '#534958',
];

const ICON_OPTIONS = [
  'tag',
  'food',
  'cart',
  'home',
  'bus',
  'medical-bag',
  'bank',
  'briefcase',
  'book',
  'music',
];

interface CategoryManagerModalProps {
  onClose: () => void;
}

export function CategoryManagerModal({ onClose }: CategoryManagerModalProps) {
  const { categories, refresh } = useCarnet();
  const db = useSQLiteContext();

  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState(COLOR_PALETTE[0]);
  const [replacementId, setReplacementId] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  const openEditor = (target: Category | 'new') => {
    setEditing(target);
    setName(target === 'new' ? '' : target.name);
    setType(target === 'new' ? 'EXPENSE' : target.type);
    setIcon(target === 'new' ? 'tag' : target.icon);
    setColor(target === 'new' ? COLOR_PALETTE[0] : target.color);
    setReplacementId(0);
    setErrorMessage('');
  };

  const handlePersist = async (shouldDelete = false) => {
    if (!editing) {
      return;
    }
    setIsWorking(true);
    setErrorMessage('');

    try {
      if (shouldDelete && editing !== 'new') {
        const alerts = await deleteCategory(
          db,
          editing.id,
          replacementId || undefined,
        );
        await sendBudgetAlerts(alerts).catch(showErrorAlert);
      } else {
        await saveCategory(
          db,
          { name: name.trim(), color, icon, type },
          editing === 'new' ? undefined : editing.id,
        );
      }
      refresh();
      setEditing(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Catégorie invalide.',
      );
    } finally {
      setIsWorking(false);
    }
  };

  const availableColors = Array.from(new Set([color, ...COLOR_PALETTE]));
  const availableIcons = Array.from(new Set([icon, ...ICON_OPTIONS]));

  return (
    <ModalSheet onClose={onClose} title="Catégories">
      {editing === null ? (
        <>
          <Button mode="contained" onPress={() => openEditor('new')}>
            Créer une catégorie
          </Button>
          {(['EXPENSE', 'INCOME'] as const).map((sectionType) => (
            <View key={sectionType}>
              <SectionTitle>
                {sectionType === 'EXPENSE' ? 'Dépenses' : 'Revenus'}
              </SectionTitle>
              {categories
                .filter((cat) => cat.type === sectionType)
                .map((cat) => (
                  <List.Item
                    key={cat.id}
                    title={cat.name}
                    left={(props) => (
                      <List.Icon {...props} color={cat.color} icon={cat.icon} />
                    )}
                    onPress={() => openEditor(cat)}
                  />
                ))}
            </View>
          ))}
        </>
      ) : (
        <>
          <FormField
            label="Nom de la catégorie"
            value={name}
            onChangeText={setName}
          />

          {editing === 'new' && (
            <ChoiceGroup
              label="Type"
              value={type}
              onChange={setType}
              options={[
                { id: 'EXPENSE', label: 'Dépense' },
                { id: 'INCOME', label: 'Revenu' },
              ]}
            />
          )}

          <SectionTitle>Couleur</SectionTitle>
          <View style={styles.pickerRow}>
            {availableColors.map((hex) => (
              <Button
                key={hex}
                mode={hex === color ? 'contained' : 'outlined'}
                buttonColor={hex}
                textColor="#ffffff"
                accessibilityLabel={`Couleur ${hex}`}
                onPress={() => setColor(hex)}
              >
                {hex === color ? '✓' : '●'}
              </Button>
            ))}
          </View>

          <SectionTitle>Icône</SectionTitle>
          <View style={styles.pickerRow}>
            {availableIcons.map((iconName) => (
              <Button
                key={iconName}
                icon={iconName}
                accessibilityLabel={`Icône ${iconName}`}
                mode={iconName === icon ? 'contained' : 'outlined'}
                onPress={() => setIcon(iconName)}
              >
                {iconName === icon ? '✓' : ''}
              </Button>
            ))}
          </View>

          {editing !== 'new' && (
            <ChoiceGroup
              label="Réaffecter les opérations avant suppression"
              value={replacementId}
              onChange={setReplacementId}
              options={[
                { id: 0, label: 'Aucune' },
                ...categories
                  .filter((cat) => cat.type === editing.type && cat.id !== editing.id)
                  .map((cat) => ({ id: cat.id, label: cat.name })),
              ]}
            />
          )}

          {!!errorMessage && <HelperText type="error">{errorMessage}</HelperText>}

          <Button
            disabled={isWorking}
            mode="contained"
            onPress={() => void handlePersist(false)}
          >
            Enregistrer
          </Button>

          {editing !== 'new' && (
            <Button
              disabled={isWorking}
              onPress={() =>
                showConfirmAlert('Supprimer la catégorie ?', editing.name, () => {
                  void handlePersist(true);
                })
              }
            >
              Supprimer la catégorie
            </Button>
          )}

          <Button onPress={() => setEditing(null)}>Retour à la liste</Button>
        </>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  pickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
});
