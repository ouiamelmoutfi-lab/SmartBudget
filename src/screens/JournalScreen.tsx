import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import { ChoiceGroup } from '../components/ChoiceGroup';
import { EntryFormModal } from '../components/EntryFormModal';
import { EntryRow } from '../components/EntryRow';
import { FormField } from '../components/FormField';
import { ScreenHeading } from '../components/SectionHeader';
import { useCarnet } from '../context/CarnetContext';
import { useAsyncQuery } from '../hooks/useAsyncQuery';
import type { Entry, EntryFilters, TransactionType } from '../models/types';
import { listEntries } from '../repositories/transactionRepository';
import { PAYMENT_METHODS } from '../utils/formatters';

const TYPE_OPTIONS: { id: '' | TransactionType; label: string }[] = [
  { id: '', label: 'Tous' },
  { id: 'EXPENSE', label: 'Dépense' },
  { id: 'INCOME', label: 'Revenu' },
];

export function JournalScreen() {
  const db = useSQLiteContext();
  const { categories, revision } = useCarnet();

  const [filters, setFilters] = useState<EntryFilters>({});
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Entry | 'new' | null>(null);

  const { data: entries, error } = useAsyncQuery(
    () => listEntries(db, filters),
    [db, revision, filters],
  );

  const updateFilters = (patch: Partial<EntryFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  return (
    <>
      <FlatList
        contentContainerStyle={styles.page}
        data={entries ?? []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={
          <View style={styles.header}>
            <ScreenHeading title="Journal" />

            <Button
              mode="contained"
              icon="plus"
              onPress={() => setEditingEntry('new')}
            >
              Ajouter une écriture
            </Button>

            <FormField
              label="Rechercher une écriture"
              value={filters.search ?? ''}
              onChangeText={(search) => updateFilters({ search })}
            />

            <Button
              mode="outlined"
              icon="tune-variant"
              onPress={() => setFiltersExpanded((current) => !current)}
            >
              {filtersExpanded ? 'Masquer les filtres' : 'Filtrer et trier'}
            </Button>

            {filtersExpanded && (
              <View style={styles.filtersBox}>
                <FormField
                  label="Du (AAAA-MM-JJ)"
                  value={filters.from ?? ''}
                  onChangeText={(from) => updateFilters({ from: from || undefined })}
                />
                <FormField
                  label="Au (AAAA-MM-JJ)"
                  value={filters.to ?? ''}
                  onChangeText={(to) => updateFilters({ to: to || undefined })}
                />

                <ChoiceGroup
                  label="Type"
                  value={filters.type ?? ''}
                  onChange={(type) => updateFilters({ type: type || undefined })}
                  options={TYPE_OPTIONS}
                />

                <ChoiceGroup
                  label="Catégorie"
                  value={filters.category_id ?? 0}
                  onChange={(id) =>
                    updateFilters({ category_id: id || undefined })
                  }
                  options={[
                    { id: 0, label: 'Toutes' },
                    ...categories.map((cat) => ({ id: cat.id, label: cat.name })),
                  ]}
                />

                <ChoiceGroup
                  label="Paiement"
                  value={filters.payment_method ?? ''}
                  onChange={(method) =>
                    updateFilters({ payment_method: method || undefined })
                  }
                  options={['', ...PAYMENT_METHODS].map((method) => ({
                    id: method,
                    label: method || 'Tous',
                  }))}
                />

                <ChoiceGroup
                  label="Trier par"
                  value={filters.sort ?? 'date'}
                  onChange={(sort) => updateFilters({ sort })}
                  options={[
                    { id: 'date', label: 'Date' },
                    { id: 'amount', label: 'Montant' },
                  ]}
                />

                <ChoiceGroup
                  label="Ordre"
                  value={filters.direction ?? 'desc'}
                  onChange={(direction) => updateFilters({ direction })}
                  options={[
                    { id: 'desc', label: 'Décroissant' },
                    { id: 'asc', label: 'Croissant' },
                  ]}
                />

                <Button onPress={() => setFilters({})}>
                  Réinitialiser les filtres
                </Button>
              </View>
            )}

            {!!error && <Text>{error}</Text>}
          </View>
        }
        ListEmptyComponent={<Text>Aucune écriture à afficher.</Text>}
        renderItem={({ item }) => (
          <EntryRow item={item} onPress={() => setEditingEntry(item)} />
        )}
      />

      {editingEntry && (
        <EntryFormModal
          entry={editingEntry === 'new' ? undefined : editingEntry}
          onClose={() => setEditingEntry(null)}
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
    gap: 15,
  },
  header: {
    gap: 13,
  },
  filtersBox: {
    gap: 12,
  },
});
