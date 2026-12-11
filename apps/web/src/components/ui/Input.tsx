import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

const CONTROL_BASE =
  'w-full rounded-lg bg-[var(--bg-canvas)] border border-[var(--border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] disabled:opacity-60';

export function FieldLabel({
  children,
  htmlFor,
  className = ''
}: {
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className={`block text-xs font-medium text-[var(--text-secondary)] mb-1.5 ${className}`}
    >
      {children}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className = '', ...props }, ref) => {
    return <input ref={ref} className={`${CONTROL_BASE} h-9 px-3 ${className}`} {...props} />;
  }
);
Input.displayName = 'Input';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className = '', children, ...props }, ref) => {
    return (
      <select ref={ref} className={`${CONTROL_BASE} h-9 px-2.5 pr-8 ${className}`} {...props}>
        {children}
      </select>
    );
  }
);
Select.displayName = 'Select';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className = '', ...props }, ref) => {
    return <textarea ref={ref} className={`${CONTROL_BASE} px-3 py-2 ${className}`} {...props} />;
  }
);
Textarea.displayName = 'Textarea';
