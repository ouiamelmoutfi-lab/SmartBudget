import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Divider, Text } from 'react-native-paper';

interface ScreenHeadingProps {
  title: string;
  action?: React.ReactNode;
}

export function ScreenHeading({ title, action }: ScreenHeadingProps) {
  return (
    <View style={styles.headingRow}>
      <Text variant="headlineMedium" style={styles.headingTitle}>
        {title}
      </Text>
      {action}
    </View>
  );
}

export function SectionTitle({ children }: { children: string }) {
  return (
    <View style={styles.sectionContainer}>
      <Text variant="titleMedium" style={styles.sectionText}>
        {children}
      </Text>
      <Divider />
    </View>
  );
}

const styles = StyleSheet.create({
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headingTitle: {
    fontWeight: '700',
    letterSpacing: -0.6,
    flexShrink: 1,
  },
  sectionContainer: {
    marginTop: 10,
    gap: 8,
  },
  sectionText: {
    fontWeight: '700',
  },
});
