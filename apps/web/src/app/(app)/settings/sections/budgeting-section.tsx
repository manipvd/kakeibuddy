'use client';

import { Card, SwitchField } from '@kbuddy/ui-web';
import { useKakeiboJapanese } from '@/lib/preferences';

export function BudgetingSection() {
  const [showJapanese, setShowJapanese] = useKakeiboJapanese();
  return (
    <Card>
      <div className="flex max-w-md flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">Budgeting</h2>
          <p className="mt-1 text-sm text-slate-500">
            Kakeibo display options for budgets and categories.
          </p>
        </div>
        <SwitchField
          label="Show Japanese kakeibo labels"
          hint="Displays pillar names like 生活必需 alongside English labels."
          checked={showJapanese}
          onChange={setShowJapanese}
        />
      </div>
    </Card>
  );
}
