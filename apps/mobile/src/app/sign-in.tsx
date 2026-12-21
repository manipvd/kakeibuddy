import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@kbuddy/ui-mobile';
import { colors, fontSizes, fontWeights, spacing } from '@kbuddy/design-tokens';
import { ErrorText, Screen } from '../components/ui';
import { useSession } from '../lib/session';

export default function SignInScreen() {
  const { signIn, authError, user } = useSession();

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.title}>KakeiBuddy</Text>
          <Text style={styles.subtitle}>
            Your household ledger — budgets, goals and spending in one place.
          </Text>
        </View>
        <View style={styles.card}>
          {user ? <Text style={styles.signedIn}>Signed in as {user.email}</Text> : null}
          <Button title="Sign in with Keycloak" onPress={signIn} />
          <ErrorText>{authError}</ErrorText>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  hero: { alignItems: 'center', marginBottom: spacing['2xl'] },
  title: {
    fontSize: fontSizes['3xl'],
    fontWeight: fontWeights.bold,
    color: colors.brand[700],
  },
  subtitle: {
    marginTop: spacing.sm,
    fontSize: fontSizes.md,
    color: colors.neutral[500],
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: 16,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  signedIn: { marginBottom: spacing.md, color: colors.neutral[600], textAlign: 'center' },
});
