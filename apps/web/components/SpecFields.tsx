'use client';

/**
 * Renders the category specification fields for the seller listing form
 * from the shared catalogue in `lib/listingSpecs.ts`. Required fields are
 * marked, every field has a real <label>, and tag fields are sharp toggle
 * chips (amenities, utilities, security) that stay touch-friendly on mobile.
 */
import { CATEGORY_SPECS, type SpecField } from '../lib/listingSpecs';
import { IconCheck } from './icons';

export type SpecValues = Record<string, string | string[]>;

function RequiredMark() {
  return (
    <span className="text-sc-brand-primary" aria-hidden="true">
      {' *'}
    </span>
  );
}

function FieldControl({
  field,
  value,
  onChange,
  error,
}: {
  field: SpecField;
  value: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
  error?: string;
}) {
  const id = `spec-${field.key}`;
  const describedBy = [error ? `${id}-error` : null, field.hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(' ') || undefined;

  if (field.kind === 'tags') {
    const selected = Array.isArray(value) ? value : [];
    return (
      <div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${id}-label`}>
          {(field.options ?? []).map((opt) => {
            const on = selected.includes(opt);
            return (
              <button
                key={opt}
                type="button"
                id={opt === selected[0] ? id : undefined}
                aria-pressed={on}
                aria-describedby={describedBy}
                onClick={() =>
                  onChange(on ? selected.filter((s) => s !== opt) : [...selected, opt])
                }
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-[4px] border px-3.5 text-sm font-medium capitalize transition-all focus-visible:outline-2 focus-visible:outline-sc-brand-emerald ${
                  on
                    ? 'border-sc-neutral-900 bg-sc-neutral-900 text-white'
                      : 'border-sc-neutral-300 bg-white text-sc-neutral-800 hover:border-sc-neutral-400'
                }`}
              >
                {on ? <IconCheck size={14} aria-hidden="true" /> : null}
                {opt.replace(/_/g, ' ')}
              </button>
            );
          })}
        </div>
        {field.hint ? (
          <p id={`${id}-hint`} className="sc-hint">
            {field.hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-sc-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'select') {
    return (
      <div>
        <select
          id={id}
          className="sc-input"
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
        >
          <option value="">Select…</option>
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        {field.hint ? (
          <p id={`${id}-hint`} className="sc-hint">
            {field.hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-sc-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (field.kind === 'textarea') {
    return (
      <div>
        <textarea
          id={id}
          className="sc-input"
          rows={3}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
        />
        {field.hint ? (
          <p id={`${id}-hint`} className="sc-hint">
            {field.hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-sc-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type={field.kind === 'number' ? 'number' : 'text'}
          inputMode={field.kind === 'number' ? 'decimal' : undefined}
          min={field.min}
          max={field.max}
          className={`sc-input ${field.unit ? 'pr-14' : ''}`}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
        />
        {field.unit ? (
          <span
            className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm font-medium text-sc-neutral-500"
            aria-hidden="true"
          >
            {field.unit}
          </span>
        ) : null}
      </div>
      {field.hint ? (
        <p id={`${id}-hint`} className="sc-hint">
          {field.hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-sc-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SpecFields({
  categorySlug,
  values,
  errors,
  onChange,
}: {
  categorySlug: string;
  values: SpecValues;
  errors: Record<string, string>;
  onChange: (key: string, value: string | string[]) => void;
}) {
  const spec = CATEGORY_SPECS[categorySlug];
  if (!spec) return null;

  const required = spec.fields.filter((f) => f.required);
  const optional = spec.fields.filter((f) => !f.required);

  return (
    <div className="space-y-5">
      {required.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {required.map((field) => (
            <div key={field.key} className={field.kind === 'textarea' || field.kind === 'tags' ? 'sm:col-span-2' : undefined}>
              <label htmlFor={`spec-${field.key}`} id={`spec-${field.key}-label`} className="sc-label">
                {field.label}
                <RequiredMark />
              </label>
              <FieldControl field={field} value={values[field.key]} onChange={(v) => onChange(field.key, v)} error={errors[field.key]} />
            </div>
          ))}
        </div>
      ) : null}

      {optional.length > 0 ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald [&::-webkit-details-marker]:hidden">
            Add more details
            <span className="text-xs font-normal text-sc-neutral-500">(optional, but they help buyers decide)</span>
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {optional.map((field) => (
              <div key={field.key} className={field.kind === 'textarea' || field.kind === 'tags' ? 'sm:col-span-2' : undefined}>
                <label htmlFor={`spec-${field.key}`} id={`spec-${field.key}-label`} className="sc-label">
                  {field.label}
                </label>
                <FieldControl field={field} value={values[field.key]} onChange={(v) => onChange(field.key, v)} error={errors[field.key]} />
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}
