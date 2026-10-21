import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
export const colors = {
  bg: '#0c141b',
  surface: '#14212c',
  border: '#283b49',
  text: '#f2f6f8',
  muted: '#a4b8c7',
  accent: '#78e0bc',
  warning: '#f1c575',
  danger: '#ffaaa5'
};
export function Page({
  title,
  subtitle,
  children
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"><Text style={styles.eyebrow}>ANTI-SCAT · PH PROTECTION</Text><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text>{children}</ScrollView>;
}
export function Card({
  children
}: {
  children: React.ReactNode;
}) {
  return <View style={styles.card}>{children}</View>;
}
export function Heading({
  children
}: {
  children: React.ReactNode;
}) {
  return <Text style={styles.heading}>{children}</Text>;
}
export function Body({
  children,
  warning = false
}: {
  children: React.ReactNode;
  warning?: boolean;
}) {
  return <Text style={[styles.body, warning && {
    color: colors.warning
  }]}>{children}</Text>;
}
export function Button({
  label,
  onPress,
  disabled = false,
  secondary = false
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{
    disabled
  }} onPress={onPress} disabled={disabled} style={({
    pressed
  }) => [styles.button, secondary && styles.secondary, (disabled || pressed) && {
    opacity: disabled ? 0.4 : 0.7
  }]}><Text style={[styles.buttonText, secondary && {
      color: colors.text
    }]}>{label}</Text></Pressable>;
}
export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} autoCapitalize="none" style={styles.input} {...props} />;
}
export const styles = StyleSheet.create({
  page: {
    padding: 24,
    paddingBottom: 40,
    gap: 16,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center'
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: colors.accent
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.text
  },
  subtitle: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 23,
    marginBottom: 8
  },
  card: {
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 12
  },
  heading: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14
  },
  grow: {
    flex: 1,
    gap: 4
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.bg,
    textAlign: 'center'
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.text,
    padding: 14,
    minHeight: 48,
    fontSize: 15
  },
  number: {
    fontSize: 32,
    fontWeight: '700',
    color: colors.text
  },
  small: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 18
  }
});
