import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function TextField({ label, error, style, ...props }: TextFieldProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.neutral[400]}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...props}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  label: { fontSize: fontSizes.sm, fontWeight: fontWeights.medium, color: colors.neutral[800] },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    backgroundColor: colors.neutral[0],
    fontSize: fontSizes.md,
    color: colors.neutral[900],
  },
  inputError: { borderColor: colors.danger },
  error: { fontSize: fontSizes.sm, color: colors.danger },
});
