'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { UserProfile } from '@kbuddy/types';
import { Button, Card, TextField, useToast } from '@kbuddy/ui-web';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Form } from '../../../../components/common/forms/form';
import { FormTextField } from '../../../../components/common/forms/form-text-field';
import { api, errorMessage, queryKeys } from '../../../../lib/api';
import { useUnsavedChanges } from '../../../../lib/use-unsaved-changes';

const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'Enter your name').max(120),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfileForm({ profile }: { profile: UserProfile }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: profile.displayName },
  });
  const save = useMutation({
    mutationFn: (input: ProfileFormValues) => api.users.updateMe(input),
    onSuccess: (updated) => {
      form.reset({ displayName: updated.displayName });
      queryClient.setQueryData(queryKeys.me, updated);
      toast('Profile saved.', { tone: 'success' });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  useUnsavedChanges(form.formState.isDirty);
  return (
    <Card>
      <Form
        form={form}
        className="flex max-w-md flex-col gap-5"
        onSubmit={(input) => save.mutate(input)}
      >
        <h2 className="text-lg font-semibold">Profile</h2>
        <TextField label="Email" value={profile.email} disabled readOnly />
        <FormTextField<ProfileFormValues>
          label="Display name"
          autoComplete="name"
          name="displayName"
        />
        <div>
          <Button type="submit" loading={save.isPending}>
            Save changes
          </Button>
        </div>
      </Form>
    </Card>
  );
}
