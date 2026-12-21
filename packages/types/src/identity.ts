import { z } from 'zod';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  /** Null until the user verifies a phone number. */
  phone: string | null;
  locale: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  id: string;
  ipAddress: string | null;
  startedAt: string;
  lastAccessAt: string;
  clients: string[];
  current: boolean;
}

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  avatarUrl: z.url().max(2048).nullable().optional(),
  locale: z
    .string()
    .regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'Use a locale such as "en" or "en-US"')
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/* OTP-verified sensitive profile changes. The flow: request a challenge (sends a code by
 * email), then confirm it. The change applies only after confirmation. */

export const VERIFICATION_TYPES = ['email', 'phone', 'password'] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];

export const requestEmailChangeSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
});
export type RequestEmailChangeInput = z.infer<typeof requestEmailChangeSchema>;

export const requestPhoneChangeSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s()-]{4,30}$/, 'Enter a valid phone number')
    .nullable(),
});
export type RequestPhoneChangeInput = z.infer<typeof requestPhoneChangeSchema>;

export const requestPasswordChangeSchema = z.object({
  password: z.string().min(8, 'Use at least 8 characters').max(128),
});
export type RequestPasswordChangeInput = z.infer<typeof requestPasswordChangeSchema>;

export const confirmVerificationSchema = z.object({
  type: z.enum(VERIFICATION_TYPES),
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Enter the 6-digit code'),
});
export type ConfirmVerificationInput = z.infer<typeof confirmVerificationSchema>;

export interface VerificationChallengeInfo {
  type: VerificationType;
  /** Where the code was sent — the new address for email changes, the current one otherwise. */
  destination: string;
  expiresAt: string;
  /** False when mail is not configured — in development the code is logged server-side instead. */
  sent: boolean;
}
