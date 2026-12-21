'use client';

import { TextField, type TextFieldProps } from '@kbuddy/ui-web';
import { useFormContext, type FieldValues, type Path } from 'react-hook-form';

export function FormTextField<T extends FieldValues>({
  name,
  ...props
}: Omit<TextFieldProps, 'name' | 'ref'> & { name: Path<T> }) {
  const { register, getFieldState, formState } = useFormContext<T>();
  return (
    <TextField
      {...props}
      error={getFieldState(name, formState).error?.message ?? props.error}
      {...register(name)}
    />
  );
}
