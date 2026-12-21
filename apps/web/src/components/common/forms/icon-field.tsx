'use client';

import {
  Banknote,
  Briefcase,
  Car,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Pill,
  PiggyBank,
  Plane,
  ShoppingCart,
  Tag,
  Target,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { SelectField } from '@kbuddy/ui-web';

/** Curated icon set for account/category/goal `icon` fields (stored as kebab-case). */
export const ICON_PRESETS: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'wallet', label: 'Wallet', Icon: Wallet },
  { value: 'banknote', label: 'Banknote', Icon: Banknote },
  { value: 'credit-card', label: 'Credit card', Icon: CreditCard },
  { value: 'piggy-bank', label: 'Piggy bank', Icon: PiggyBank },
  { value: 'trending-up', label: 'Investments', Icon: TrendingUp },
  { value: 'home', label: 'Home', Icon: Home },
  { value: 'car', label: 'Car', Icon: Car },
  { value: 'plane', label: 'Travel', Icon: Plane },
  { value: 'gift', label: 'Gift', Icon: Gift },
  { value: 'heart', label: 'Health', Icon: Heart },
  { value: 'briefcase', label: 'Work', Icon: Briefcase },
  { value: 'utensils', label: 'Food', Icon: UtensilsCrossed },
  { value: 'shopping-cart', label: 'Shopping', Icon: ShoppingCart },
  { value: 'gamepad-2', label: 'Entertainment', Icon: Gamepad2 },
  { value: 'graduation-cap', label: 'Education', Icon: GraduationCap },
  { value: 'pill', label: 'Medical', Icon: Pill },
  { value: 'tag', label: 'Tag', Icon: Tag },
  { value: 'target', label: 'Target', Icon: Target },
];

export const iconPreset = (value: string) =>
  ICON_PRESETS.find((i) => i.value === value)?.Icon ?? Tag;

/** Icon picker bound to the shared preset list — controlled, use via Controller. */
export function IconField({
  label,
  value,
  onValueChange,
  error,
  required,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  error?: string;
  required?: boolean;
}) {
  const Icon = iconPreset(value);
  return (
    <div className="flex items-end gap-2">
      <span
        className="mini-icon mb-0.5 shrink-0"
        style={{ borderColor: 'var(--border-default)' }}
        aria-hidden
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <SelectField
          label={label}
          required={required}
          value={value}
          onValueChange={onValueChange}
          error={error}
          options={ICON_PRESETS.map((i) => ({ value: i.value, label: i.label }))}
        />
      </div>
    </div>
  );
}
