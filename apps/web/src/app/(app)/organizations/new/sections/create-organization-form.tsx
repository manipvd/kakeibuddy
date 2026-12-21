'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createOrganizationSchema, type CreateOrganizationInput } from '@kbuddy/types';
import { Button, buttonClasses, Card, useToast } from '@kbuddy/ui-web';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { usePortal } from '@/components/portal-shell';
import { usePreference } from '@/lib/use-preference';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { useUnsavedChanges } from '@/lib/use-unsaved-changes';

export function CreateOrganizationForm() {
  const router = useRouter();
  const { preferenceKey } = usePortal();
  const [, setOrganization] = usePreference(`${preferenceKey}:organization`);
  const queryClient = useQueryClient();
  const toast = useToast();
  const form = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: { name: '' },
  });
  const create = useMutation({
    mutationFn: (input: CreateOrganizationInput) => api.organizations.create(input),
    onSuccess: async (organization) => {
      setOrganization(organization.id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.organizations });
      router.push(`/members`);
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });
  useUnsavedChanges(form.formState.isDirty && !create.isSuccess);
  return (
    <Card>
      <Form form={form} className="flex flex-col gap-5" onSubmit={(input) => create.mutate(input)}>
        <FormTextField<CreateOrganizationInput>
          label="Organization name"
          autoComplete="organization"
          hint="You can change this later."
          name="name"
        />
        <div className="flex justify-end gap-3">
          <Link href="/dashboard" className={buttonClasses('ghost')}>
            Cancel
          </Link>
          <Button type="submit" loading={create.isPending || create.isSuccess}>
            Create organization
          </Button>
        </div>
      </Form>
    </Card>
  );
}
