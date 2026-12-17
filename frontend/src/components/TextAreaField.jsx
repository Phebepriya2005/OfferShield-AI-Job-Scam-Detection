import { useId } from "react";

export default function TextAreaField({
  label,
  error,
  hint,
  className = "",
  value = "",
  maxLength,
  ...textareaProps
}) {
  const id = useId();
  const messageId = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-navy-800">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={messageId}
        className={`input resize-y ${
          error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : ""
        }`}
        {...textareaProps}
      />
      <div className="mt-1.5 flex items-start justify-between gap-4">
        {error ? (
          <p id={messageId} role="alert" className="text-sm text-red-600">
            {error}
          </p>
        ) : (
          <p id={messageId} className="text-xs text-navy-500">
            {hint}
          </p>
        )}
        {maxLength && (
          <p className="shrink-0 text-xs text-navy-400">
            {value.length.toLocaleString()} / {maxLength.toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}