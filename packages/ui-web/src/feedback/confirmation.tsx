'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, MessageSquareText } from 'lucide-react';
import { Dialog } from './dialog.js';
import { Button } from '../primitives/button.js';
import { TextField } from '../forms/text-field.js';
export interface ConfirmationOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
}
export interface PromptOptions extends ConfirmationOptions {
  label: string;
  initialValue?: string;
  maxLength?: number;
}
export function ConfirmationDialog({
  open,
  onConfirm,
  onCancel,
  ...options
}: ConfirmationOptions & { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={open} title={options.title} description={options.description} onClose={onCancel}>
      <div className="ui-decision-icon" data-tone={options.tone ?? 'primary'}>
        <AlertTriangle size={24} />
      </div>
      <div className="ui-decision-actions">
        <Button variant="secondary" onClick={onCancel}>
          {options.cancelLabel ?? 'Cancel'}
        </Button>
        <Button variant={options.tone ?? 'primary'} onClick={onConfirm}>
          {options.confirmLabel ?? 'Continue'}
        </Button>
      </div>
    </Dialog>
  );
}
function PromptDialog({
  options,
  finish,
}: {
  options: PromptOptions;
  finish: (value: string | null) => void;
}) {
  const [value, setValue] = useState(options.initialValue ?? '');
  const [error, setError] = useState('');
  return (
    <Dialog
      open
      title={options.title}
      description={options.description}
      onClose={() => finish(null)}
    >
      <div className="ui-decision-icon">
        <MessageSquareText size={24} />
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!value.trim()) {
            setError('Enter a value to continue');
            return;
          }
          finish(value.trim());
        }}
      >
        <TextField
          label={options.label}
          value={value}
          maxLength={options.maxLength ?? 100}
          error={error}
          onChange={(event) => {
            setValue(event.target.value);
            setError('');
          }}
        />
        <div className="ui-decision-actions">
          <Button variant="secondary" onClick={() => finish(null)}>
            {options.cancelLabel ?? 'Cancel'}
          </Button>
          <Button type="submit">{options.confirmLabel ?? 'Save'}</Button>
        </div>
      </form>
    </Dialog>
  );
}
type Decision =
  | {
      id: number;
      kind: 'confirm';
      options: ConfirmationOptions;
      settle: (value: boolean) => void;
      done: boolean;
    }
  | {
      id: number;
      kind: 'prompt';
      options: PromptOptions;
      settle: (value: string | null) => void;
      done: boolean;
    };
const Context = createContext<{
  confirm: (options: ConfirmationOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
} | null>(null);
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Decision[]>([]);
  const pending = useRef(new Set<Decision>());
  const serial = useRef(0);
  const enqueue = useCallback((entry: Decision) => {
    pending.current.add(entry);
    setQueue((current) => [...current, entry]);
  }, []);
  const confirm = useCallback(
    (options: ConfirmationOptions) =>
      new Promise<boolean>((settle) =>
        enqueue({ id: ++serial.current, kind: 'confirm', options, settle, done: false }),
      ),
    [enqueue],
  );
  const prompt = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((settle) =>
        enqueue({ id: ++serial.current, kind: 'prompt', options, settle, done: false }),
      ),
    [enqueue],
  );
  useEffect(() => {
    const entries = pending.current;
    return () => {
      for (const entry of entries) {
        if (entry.kind === 'confirm') entry.settle(false);
        else entry.settle(null);
      }
      entries.clear();
    };
  }, []);
  const current = queue[0];
  const finish = (value: boolean | string | null) => {
    if (!current || current.done) return;
    current.done = true;
    pending.current.delete(current);
    if (current.kind === 'confirm') current.settle(value === true);
    else current.settle(typeof value === 'string' ? value : null);
    setQueue((entries) => entries.filter((entry) => entry.id !== current.id));
  };
  const context = useMemo(() => ({ confirm, prompt }), [confirm, prompt]);
  return (
    <Context.Provider value={context}>
      {children}
      {current?.kind === 'confirm' ? (
        <ConfirmationDialog
          {...current.options}
          open
          onConfirm={() => finish(true)}
          onCancel={() => finish(false)}
        />
      ) : current ? (
        <PromptDialog key={current.id} options={current.options} finish={finish} />
      ) : null}
    </Context.Provider>
  );
}
export function useConfirmation() {
  const value = useContext(Context);
  if (!value) throw new Error('useConfirmation requires ConfirmationProvider');
  return value;
}
