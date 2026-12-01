import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, Text } from 'react-native-paper';

export interface ChoiceOption<T extends string | number> {
  id: T;
  label: string;
}

interface ChoiceGroupProps<T extends string | number> {
  label: string;
  options: ChoiceOption<T>[];
  value: T;
  onChange: (nextValue: T) => void;
}

export function ChoiceGroup<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: ChoiceGroupProps<T>) {
  return (
    <View style={styles.container}>
      <Text variant="labelLarge">{label}</Text>
      <View style={styles.chipRow}>
        {options.map((option) => (
          <Chip
            key={option.id}
            selected={option.id === value}
            onPress={() => onChange(option.id)}
          >
            {option.label}
          </Chip>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
});
