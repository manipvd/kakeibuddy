'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CATEGORY_TYPES,
  KAKEIBO_PILLARS,
  type Category,
  type CategoryType,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from '@kbuddy/types';
import {
  Alert,
  Button,
  buttonClasses,
  Card,
  Dialog,
  SelectField,
  SwitchField,
  useToast,
} from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { ColorField } from '@/components/common/forms/color-field';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { IconField, iconPreset } from '@/components/common/forms/icon-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { pillarLabel, useKakeiboJapanese } from '@/lib/preferences';

const TYPE_LABELS: Record<CategoryType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
};

const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  type: z.enum(CATEGORY_TYPES),
  parentId: z.string(),
  kakeiboPillar: z.enum(KAKEIBO_PILLARS).or(z.literal('')),
  color: z.string(),
  icon: z.string(),
  sortOrder: z.string().trim(),
  isActive: z.boolean(),
});
type CategoryFormValues = z.infer<typeof categoryFormSchema>;

const toFormValues = (category: Category | null): CategoryFormValues => ({
  name: category?.name ?? '',
  type: category?.type ?? 'expense',
  parentId: category?.parentId ?? '',
  kakeiboPillar: category?.kakeiboPillar ?? '',
  color: category?.color ?? '#0f766e',
  icon: category?.icon ?? 'tag',
  sortOrder: category?.sortOrder ? String(category.sortOrder) : '',
  isActive: category?.isActive ?? true,
});

function CategoryForm({
  category,
  orgId,
  workspaceId,
  categories,
  onDone,
}: {
  category: Category | null;
  orgId: string;
  workspaceId: string;
  categories: Category[];
  onDone: () => void;
}) {
  const [showJa] = useKakeiboJapanese();
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: toFormValues(category),
  });
  const type = useWatch({ control: form.control, name: 'type' });
  // Parents must share the category's type and can't be the category itself.
  const parentOptions = categories
    .filter(
      (c) =>
        c.id !== category?.id &&
        c.type === type &&
        !c.parentId &&
        (c.isSystem || c.workspaceId === workspaceId),
    )
    .map((c) => ({ value: c.id, label: c.name }));

  const save = useMutation({
    mutationFn: (values: CategoryFormValues) => {
      const shared = {
        name: values.name,
        type: values.type,
        parentId: values.parentId || null,
        kakeiboPillar:
          values.type === 'expense' && values.kakeiboPillar ? values.kakeiboPillar : null,
        color: values.color,
        icon: values.icon,
        sortOrder: values.sortOrder ? Number(values.sortOrder) : 0,
      };
      if (category) {
        return api.finance.updateCategory(orgId, workspaceId, category.id, {
          ...shared,
          isActive: values.isActive,
        } satisfies UpdateCategoryInput);
      }
      return api.finance.createCategory(orgId, workspaceId, {
        ...shared,
      } satisfies CreateCategoryInput);
    },
    onSuccess: () => {
      toast(category ? 'Category updated' : 'Category created', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.categories(orgId, workspaceId),
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const select = (
    name: 'type' | 'parentId' | 'kakeiboPillar',
    label: string,
    options: { value: string; label: string }[],
    placeholder?: string,
    required = false,
  ) => (
    <Controller
      key={name}
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <SelectField
          label={label}
          required={required}
          placeholder={placeholder}
          value={field.value}
          onValueChange={field.onChange}
          error={fieldState.error?.message}
          options={options}
        />
      )}
    />
  );

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <FormTextField<CategoryFormValues> label="Name" name="name" required autoFocus />
      <div className="grid grid-cols-2 gap-3">
        {select(
          'type',
          'Type',
          CATEGORY_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] })),
          undefined,
          true,
        )}
        {select('parentId', 'Parent', [{ value: '', label: 'None (top level)' }, ...parentOptions])}
      </div>
      {type === 'expense' &&
        select(
          'kakeiboPillar',
          'Kakeibo pillar',
          [
            { value: '', label: 'None' },
            ...KAKEIBO_PILLARS.map((p) => ({ value: p, label: pillarLabel(p, showJa) })),
          ],
          'None',
        )}
      <div className="grid grid-cols-2 gap-3">
        <Controller
          control={form.control}
          name="color"
          render={({ field, fieldState }) => (
            <ColorField
              label="Color"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={form.control}
          name="icon"
          render={({ field, fieldState }) => (
            <IconField
              label="Icon"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
      </div>
      <FormTextField<CategoryFormValues>
        label="Sort order"
        name="sortOrder"
        inputMode="numeric"
        placeholder="0"
      />
      {category && (
        <Controller
          control={form.control}
          name="isActive"
          render={({ field }) => (
            <SwitchField
              label="Active"
              hint="Inactive categories stay on old transactions but can't be picked for new ones."
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </div>
    </Form>
  );
}

function CategoryCard({
  category,
  onEdit,
  onDelete,
  deleting,
}: {
  category: Category;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const [showJa] = useKakeiboJapanese();
  const Icon = iconPreset(category.icon);
  const editable = !category.isSystem;
  return (
    <Card className={category.isActive ? '' : 'opacity-60'}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className="mini-icon mt-0.5 shrink-0"
            style={{ color: category.color, borderColor: category.color }}
            aria-hidden
          >
            <Icon size={15} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold">
              {category.parentId ? '↳ ' : ''}
              {category.name}
            </h3>
            <p className="text-xs text-slate-500">
              {TYPE_LABELS[category.type]}
              {category.kakeiboPillar
                ? ` · ${pillarLabel(category.kakeiboPillar, showJa)} pillar`
                : ''}
              {category.isSystem ? ' · system' : ''}
              {!category.isActive ? ' · inactive' : ''}
            </p>
          </div>
        </div>
        {editable && (
          <div className="flex shrink-0 gap-1">
            <button className="icon-button" aria-label={`Edit ${category.name}`} onClick={onEdit}>
              <Pencil size={15} />
            </button>
            <button
              className="icon-button"
              aria-label={`Delete ${category.name}`}
              disabled={deleting}
              onClick={onDelete}
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </Card>
  );
}

export function CategoriesSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; category: Category | null }>({
    open: false,
    category: null,
  });

  const enabled = !!organizationId && !!workspaceId;
  const categories = useQuery({
    queryKey: queryKeys.finance.categories(organizationId, workspaceId),
    queryFn: () => api.finance.categories(organizationId, workspaceId),
    enabled,
  });

  const remove = useMutation({
    mutationFn: (categoryId: string) =>
      api.finance.deleteCategory(organizationId, workspaceId, categoryId),
    onSuccess: () => {
      toast('Category deleted', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.categories(organizationId, workspaceId),
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Money"
          title="Categories."
          description="How your spending is labelled — kakeibo pillars included."
        />
        <Card>
          <EmptyState
            icon={Tags}
            title="No workspace selected"
            description="Pick a household and workspace above to manage its categories."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const all = categories.data ?? [];
  const customCount = all.filter((c) => !c.isSystem).length;

  return (
    <>
      <PageHeading
        eyebrow="Money"
        title="Categories."
        description="How your spending is labelled — kakeibo pillars included."
        action={
          <Button onClick={() => setDialog({ open: true, category: null })}>
            <Plus size={16} /> Add category
          </Button>
        }
      />

      {categories.isError && <Alert tone="danger">{errorMessage(categories.error)}</Alert>}
      {categories.isPending && (
        <div className="skeleton" role="status" aria-label="Loading categories" />
      )}

      {categories.data && all.length === 0 && (
        <Card>
          <EmptyState
            icon={Tags}
            title="No categories"
            description="Categories appear once the workspace is seeded — or add your own."
          >
            <Button onClick={() => setDialog({ open: true, category: null })}>
              <Plus size={16} /> Add category
            </Button>
          </EmptyState>
        </Card>
      )}

      {categories.data && all.length > 0 && (
        <p className="mb-4 text-sm text-slate-500">
          {all.length} categories · {customCount} custom · system categories can't be edited
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {all.map((category) => (
          <CategoryCard
            key={category.id}
            category={category}
            deleting={remove.isPending}
            onEdit={() => setDialog({ open: true, category })}
            onDelete={() => {
              if (
                window.confirm(
                  `Delete "${category.name}"? Categories used by transactions can't be deleted — deactivate them instead.`,
                )
              ) {
                remove.mutate(category.id);
              }
            }}
          />
        ))}
      </div>

      <Dialog
        open={dialog.open}
        title={dialog.category ? `Edit ${dialog.category.name}` : 'New category'}
        onClose={() => setDialog({ open: false, category: null })}
      >
        {dialog.open && (
          <CategoryForm
            key={dialog.category?.id ?? 'new'}
            category={dialog.category}
            orgId={organizationId}
            workspaceId={workspaceId}
            categories={all}
            onDone={() => setDialog({ open: false, category: null })}
          />
        )}
      </Dialog>
    </>
  );
}
