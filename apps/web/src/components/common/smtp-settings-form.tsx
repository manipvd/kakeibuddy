'use client';

import { useState } from 'react';
import { Button, InputField, SwitchField } from '@kbuddy/ui-web';
import type { OrganizationSmtpSettings, UpdateSmtpSettingsInput } from '@kbuddy/types';

/**
 * Shared SMTP editor used at both the organization and common (platform) levels. Empty fields are
 * sent as null — at the organization level that means "inherit the common value" once resolution
 * is applied to mail delivery.
 */
export function SmtpSettingsForm({
  value,
  canEdit,
  saving,
  emptyMeansInherit,
  onSubmit,
}: {
  value: OrganizationSmtpSettings;
  canEdit: boolean;
  saving: boolean;
  /** Organization level: clearing a field inherits the common value. Common level: clears it. */
  emptyMeansInherit: boolean;
  onSubmit: (input: UpdateSmtpSettingsInput) => void;
}) {
  const [form, setForm] = useState({
    host: value.host ?? '',
    port: value.port ? String(value.port) : '',
    secure: value.secure ?? true,
    username: value.username ?? '',
    password: '',
    fromEmail: value.fromEmail ?? '',
    fromName: value.fromName ?? '',
  });

  const patch = (partial: Partial<typeof form>) =>
    setForm((current) => ({ ...current, ...partial }));

  const emptyHint = emptyMeansInherit ? 'Empty — inherits common' : 'Not set';

  return (
    <form
      className="mt-4 grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          host: form.host || null,
          port: form.port ? Number(form.port) : null,
          secure: form.secure,
          username: form.username || null,
          fromEmail: form.fromEmail || null,
          fromName: form.fromName || null,
          // Empty means "keep the stored password" — only sent when the user typed one.
          ...(form.password ? { password: form.password } : {}),
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <InputField
          className="sm:col-span-2"
          label="Host"
          placeholder={emptyMeansInherit ? emptyHint : 'smtp.example.com'}
          value={form.host}
          disabled={!canEdit}
          onChange={(event) => patch({ host: event.target.value })}
        />
        <InputField
          label="Port"
          type="number"
          min={1}
          max={65535}
          placeholder={emptyMeansInherit ? emptyHint : '587'}
          value={form.port}
          disabled={!canEdit}
          onChange={(event) => patch({ port: event.target.value })}
        />
        <InputField
          label="Username"
          placeholder={emptyMeansInherit ? emptyHint : ''}
          value={form.username}
          disabled={!canEdit}
          onChange={(event) => patch({ username: event.target.value })}
        />
        <InputField
          label="Password"
          type="password"
          placeholder={value.hasPassword ? '••••••••  (stored — type to replace)' : ''}
          value={form.password}
          disabled={!canEdit}
          onChange={(event) => patch({ password: event.target.value })}
        />
        <div className="flex items-end pb-2">
          <SwitchField
            label="Use TLS/SSL"
            checked={form.secure}
            disabled={!canEdit}
            onChange={(secure) => patch({ secure })}
          />
        </div>
        <InputField
          label="From email"
          type="email"
          placeholder={emptyMeansInherit ? emptyHint : 'bookings@example.com'}
          value={form.fromEmail}
          disabled={!canEdit}
          onChange={(event) => patch({ fromEmail: event.target.value })}
        />
        <InputField
          className="sm:col-span-2"
          label="From name"
          placeholder={emptyMeansInherit ? emptyHint : 'Acme Studio'}
          value={form.fromName}
          disabled={!canEdit}
          onChange={(event) => patch({ fromName: event.target.value })}
        />
      </div>
      {canEdit && (
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-400">
            Passwords are encrypted with AES-256-GCM before storage and never returned by the API.
          </p>
          <Button type="submit" loading={saving}>
            Save SMTP settings
          </Button>
        </div>
      )}
    </form>
  );
}
