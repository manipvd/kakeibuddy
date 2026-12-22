'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  tripStatus,
  type CreateTripInput,
  type Trip,
  type TripPerson,
  type TripStatus,
  type UpdateTripInput,
} from '@kbuddy/types';
import { Alert, Button, buttonClasses, Card, Dialog, useToast } from '@kbuddy/ui-web';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plane, Plus, Trash2, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { EmptyState } from '@/components/common/empty-state';
import { ColorField } from '@/components/common/forms/color-field';
import { CurrencyField } from '@/components/common/forms/currency-field';
import { Form } from '@/components/common/forms/form';
import { FormTextField } from '@/components/common/forms/form-text-field';
import { PageHeading } from '@/components/common/page-heading';
import { usePortal } from '@/components/portal-shell';
import { api, errorMessage, queryKeys } from '@/lib/api';
import { formatMinor, minorToInput, parseMinor } from '@/lib/money';
import { useBaseCurrency } from '@/lib/preferences';

const STATUS_META: Record<TripStatus, { label: string; className: string }> = {
  upcoming: { label: 'Upcoming', className: 'bg-sky-50 text-sky-700' },
  active: { label: 'Active', className: 'bg-emerald-50 text-emerald-700' },
  completed: { label: 'Completed', className: 'bg-slate-100 text-slate-600' },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const tripFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    icon: z.string().trim().max(16),
    startDate: z.string().regex(DATE, 'Pick a start date'),
    endDate: z.string().regex(DATE, 'Pick an end date'),
    budget: z.string().trim(),
    currency: z.string(),
    color: z.string(),
    notes: z.string().max(4000),
    people: z.array(
      z.object({
        name: z.string().trim().max(120),
        contactPhone: z.string().trim().max(30),
      }),
    ),
  })
  .superRefine((values, ctx) => {
    if (values.endDate < values.startDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'End date must be on or after the start date',
      });
    }
    if (values.budget.trim() && !parseMinor(values.budget)) {
      ctx.addIssue({
        code: 'custom',
        path: ['budget'],
        message: 'Enter an amount like 120.50',
      });
    }
    values.people.forEach((person, index) => {
      if (person.name.trim() && !person.contactPhone.trim()) return;
      if (!person.name.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['people', index, 'name'],
          message: 'Name is required',
        });
      }
    });
  });
type TripFormValues = z.infer<typeof tripFormSchema>;

const toFormValues = (trip: Trip | null, fallbackCurrency: string): TripFormValues => ({
  name: trip?.name ?? '',
  icon: trip?.icon ?? '',
  startDate: trip?.startDate ?? new Date().toISOString().slice(0, 10),
  endDate: trip?.endDate ?? new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  budget: trip?.budgetMinor != null ? minorToInput(trip.budgetMinor) : '',
  currency: trip?.currency ?? fallbackCurrency,
  color: trip?.color ?? '#0f766e',
  notes: trip?.notes ?? '',
  people: (trip?.people ?? []).map((p) => ({
    name: p.name,
    contactPhone: p.contactPhone ?? '',
  })),
});

const AVATAR_COLORS = ['#0f766e', '#1d4ed8', '#7c3aed', '#db2777', '#ea580c', '#ca8a04'];

function TripForm({
  trip,
  orgId,
  workspaceId,
  fallbackCurrency,
  onDone,
}: {
  trip: Trip | null;
  orgId: string;
  workspaceId: string;
  fallbackCurrency: string;
  onDone: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm<TripFormValues>({
    resolver: zodResolver(tripFormSchema),
    defaultValues: toFormValues(trip, fallbackCurrency),
  });
  const peopleFields = useFieldArray({ control: form.control, name: 'people' });
  const currency = form.watch('currency');

  const save = useMutation({
    mutationFn: (values: TripFormValues) => {
      const budgetMinor = values.budget.trim() ? parseMinor(values.budget)! : null;
      const people: TripPerson[] = values.people
        .filter((p) => p.name.trim())
        .map((p, index) => ({
          id: trip?.people[index]?.id ?? crypto.randomUUID(),
          name: p.name.trim(),
          ...(p.contactPhone.trim() && { contactPhone: p.contactPhone.trim() }),
          avatarColor: AVATAR_COLORS[index % AVATAR_COLORS.length],
        }));
      const shared = {
        name: values.name,
        icon: values.icon || null,
        startDate: values.startDate,
        endDate: values.endDate,
        budgetMinor,
        currency: values.currency || null,
        color: values.color,
        notes: values.notes || null,
        people,
      };
      return trip
        ? api.finance.updateTrip(orgId, workspaceId, trip.id, shared satisfies UpdateTripInput)
        : api.finance.createTrip(orgId, workspaceId, shared satisfies CreateTripInput);
    },
    onSuccess: () => {
      toast(trip ? 'Trip updated' : 'Trip created', { tone: 'success' });
      void queryClient.invalidateQueries({ queryKey: queryKeys.finance.trips(orgId, workspaceId) });
      void queryClient.invalidateQueries({
        queryKey: ['finance', orgId, workspaceId, 'transactions'],
      });
      onDone();
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  return (
    <Form form={form} className="flex flex-col gap-4" onSubmit={(v) => save.mutate(v)}>
      <div className="grid grid-cols-[auto_1fr] items-end gap-3">
        <FormTextField<TripFormValues> label="Icon" name="icon" placeholder="🏖️" maxLength={16} />
        <FormTextField<TripFormValues>
          label="Trip name"
          name="name"
          placeholder="e.g. Goa getaway"
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<TripFormValues> label="Start" name="startDate" type="date" required />
        <FormTextField<TripFormValues> label="End" name="endDate" type="date" required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormTextField<TripFormValues>
          label={currency ? `Budget (${currency})` : 'Budget'}
          name="budget"
          inputMode="decimal"
          placeholder="Optional"
        />
        <Controller
          control={form.control}
          name="currency"
          render={({ field, fieldState }) => (
            <CurrencyField
              label="Currency"
              value={field.value}
              onValueChange={field.onChange}
              error={fieldState.error?.message}
              emptyLabel="Auto"
            />
          )}
        />
      </div>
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
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
            <Users size={14} /> People on this trip
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={peopleFields.fields.length >= 30}
            onClick={() => peopleFields.append({ name: '', contactPhone: '' })}
          >
            <Plus size={14} /> Add person
          </Button>
        </div>
        {peopleFields.fields.map((field, index) => (
          <div key={field.id} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <FormTextField<TripFormValues>
                label="Name"
                name={`people.${index}.name`}
                placeholder="Travel companion"
              />
            </div>
            <div className="w-40 shrink-0">
              <FormTextField<TripFormValues>
                label="Phone (optional)"
                name={`people.${index}.contactPhone`}
                placeholder="+91 …"
              />
            </div>
            <button
              type="button"
              className="icon-button mb-0.5 shrink-0"
              aria-label="Remove person"
              onClick={() => peopleFields.remove(index)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <FormTextField<TripFormValues> label="Notes" name="notes" placeholder="Plans, bookings…" />
      <div className="flex justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {trip ? 'Save changes' : 'Create trip'}
        </Button>
      </div>
    </Form>
  );
}

export function TripsSection() {
  const { organizationId, workspaceId } = usePortal();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [baseCurrency] = useBaseCurrency(organizationId, workspaceId);
  const [dialog, setDialog] = useState<{ open: boolean; trip: Trip | null }>({
    open: false,
    trip: null,
  });

  const accounts = useQuery({
    queryKey: queryKeys.finance.accounts(organizationId, workspaceId),
    queryFn: () => api.finance.accounts(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });
  const trips = useQuery({
    queryKey: queryKeys.finance.trips(organizationId, workspaceId),
    queryFn: () => api.finance.trips(organizationId, workspaceId),
    enabled: !!organizationId && !!workspaceId,
  });

  const remove = useMutation({
    mutationFn: (tripId: string) => api.finance.deleteTrip(organizationId, workspaceId, tripId),
    onSuccess: () => {
      toast('Trip deleted', { tone: 'success' });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.finance.trips(organizationId, workspaceId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['finance', organizationId, workspaceId, 'transactions'],
      });
    },
    onError: (error) => toast(errorMessage(error), { tone: 'danger' }),
  });

  const confirmDelete = (trip: Trip) => {
    if (
      window.confirm(
        `Delete "${trip.name}"? Transactions keep their records but are unlinked from the trip.`,
      )
    ) {
      remove.mutate(trip.id);
    }
  };

  if (!organizationId || !workspaceId) {
    return (
      <>
        <PageHeading
          eyebrow="Money"
          title="Trips."
          description="Group spending by trip — expenses inside the dates link automatically."
        />
        <Card>
          <EmptyState
            icon={Plane}
            title="No workspace selected"
            description="Pick a household and workspace above to manage trips."
          >
            <Link href="/organizations/new" className={buttonClasses('secondary')}>
              Create a household
            </Link>
          </EmptyState>
        </Card>
      </>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const groups: Record<TripStatus, Trip[]> = { upcoming: [], active: [], completed: [] };
  for (const trip of trips.data ?? []) groups[tripStatus(trip, today)].push(trip);
  const fallbackCurrency = baseCurrency || accounts.data?.[0]?.currency || 'USD';

  return (
    <>
      <PageHeading
        eyebrow="Money"
        title="Trips."
        description="Group spending by trip — expenses inside the dates link automatically."
        action={
          <Button onClick={() => setDialog({ open: true, trip: null })}>
            <Plus size={16} /> New trip
          </Button>
        }
      />

      {trips.isError && <Alert tone="danger">{errorMessage(trips.error)}</Alert>}
      {trips.isPending && <div className="skeleton" role="status" aria-label="Loading trips" />}

      {trips.data?.length === 0 && (
        <Card>
          <EmptyState
            icon={Plane}
            title="No trips yet"
            description="Create a trip to auto-group the expenses you make while travelling."
          >
            <Button onClick={() => setDialog({ open: true, trip: null })}>
              <Plus size={16} /> New trip
            </Button>
          </EmptyState>
        </Card>
      )}

      {(['active', 'upcoming', 'completed'] as const).map(
        (status) =>
          groups[status].length > 0 && (
            <section key={status} className="mb-6">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {STATUS_META[status].label}
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {groups[status].map((trip) => (
                  <Card key={trip.id} className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/trips/${trip.id}`} className="flex min-w-0 items-center gap-2">
                        <span className="text-xl" aria-hidden>
                          {trip.icon || '✈️'}
                        </span>
                        <span className="truncate text-sm font-semibold">{trip.name}</span>
                      </Link>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_META[status].className}`}
                      >
                        {STATUS_META[status].label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {trip.startDate} → {trip.endDate}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Users size={12} /> {trip.people.length}
                      </span>
                      {trip.budgetMinor != null && trip.currency && (
                        <span>Budget {formatMinor(trip.budgetMinor, trip.currency)}</span>
                      )}
                    </div>
                    <div className="mt-auto flex justify-end gap-1 border-t border-line pt-2">
                      <button
                        className="icon-button"
                        aria-label={`Edit ${trip.name}`}
                        onClick={() => setDialog({ open: true, trip })}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${trip.name}`}
                        disabled={remove.isPending}
                        onClick={() => confirmDelete(trip)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ),
      )}

      <Dialog
        open={dialog.open}
        title={dialog.trip ? 'Edit trip' : 'New trip'}
        onClose={() => setDialog({ open: false, trip: null })}
      >
        {dialog.open && (
          <TripForm
            key={dialog.trip?.id ?? 'new'}
            trip={dialog.trip}
            orgId={organizationId}
            workspaceId={workspaceId}
            fallbackCurrency={fallbackCurrency}
            onDone={() => setDialog({ open: false, trip: null })}
          />
        )}
      </Dialog>
    </>
  );
}
