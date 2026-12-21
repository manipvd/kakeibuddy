import { Search } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';

export function SearchField({
  label,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  return (
    <label className="catalog-search">
      <Search size={17} />
      <span className="sr-only">{label}</span>
      <input suppressHydrationWarning {...props} type="search" />
    </label>
  );
}
