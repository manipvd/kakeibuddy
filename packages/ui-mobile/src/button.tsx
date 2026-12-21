import { colors, fontSizes, fontWeights, radii, spacing } from '@kbuddy/design-tokens';
import { ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps } from 'react-native';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  accentColor?: string;
}

export function Button({
  title,
  variant = 'primary',
  loading = false,
  disabled,
  accentColor = colors.brand[600],
  ...props
}: ButtonProps) {
  const primary = variant === 'primary';
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        primary ? { backgroundColor: accentColor } : styles.secondary,
        (pressed || inactive) && styles.dimmed,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.neutral[0] : accentColor} />
      ) : (
        <Text style={[styles.label, { color: primary ? colors.neutral[0] : colors.neutral[900] }]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: {
    backgroundColor: colors.neutral[0],
    borderWidth: 1,
    borderColor: colors.neutral[300],
  },
  dimmed: { opacity: 0.6 },
  label: { fontSize: fontSizes.md, fontWeight: fontWeights.semibold },
});
