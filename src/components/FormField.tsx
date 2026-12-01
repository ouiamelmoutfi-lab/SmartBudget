import React from 'react';
import { TextInput } from 'react-native-paper';

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  numeric?: boolean;
  multiline?: boolean;
}

export function FormField({
  label,
  value,
  onChangeText,
  numeric = false,
  multiline = false,
}: FormFieldProps) {
  return (
    <TextInput
      label={label}
      accessibilityLabel={label}
      mode="outlined"
      value={value}
      onChangeText={onChangeText}
      keyboardType={numeric ? 'decimal-pad' : 'default'}
      multiline={multiline}
    />
  );
}
