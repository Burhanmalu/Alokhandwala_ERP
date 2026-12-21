'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import { FieldErrors } from '@/lib/form-validation';

export function FieldErrorMessage({
  error,
  id,
}: {
  error?: string;
  id?: string;
}) {
  if (!error) return null;
  return (
    <p
      id={id}
      role="alert"
      className="mt-1 text-[11px] font-semibold text-rose-700 flex items-start gap-1 leading-snug"
    >
      <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
      <span>{error}</span>
    </p>
  );
}

export function FormValidationSummary({
  errors,
  generalError,
}: {
  errors: FieldErrors;
  generalError?: string | null;
}) {
  const errorCount = Object.values(errors).filter(Boolean).length;
  if (errorCount === 0 && !generalError) return null;

  return (
    <div
      role="alert"
      className="p-3 bg-rose-50 border border-rose-300 rounded-lg text-xs text-rose-900 space-y-1 shadow-2xs"
    >
      <div className="flex items-start gap-2 font-bold">
        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        <span>
          {generalError ||
            `Please correct ${errorCount} ${errorCount === 1 ? 'error' : 'errors'} below before submitting.`}
        </span>
      </div>
    </div>
  );
}
