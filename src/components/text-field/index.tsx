import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
} from "react";
import { X } from "lucide-react";

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  /** Shown in brackets after the label, e.g. "optional". */
  hint?: string;
  /** Helper text shown below the input. */
  description?: string;
  /** Accessible name for the clear button. Defaults to "Clear <label>". */
  clearLabel?: string;
  onClear?: () => void;
};

/**
 * Labelled text input with a small clear button that appears once the field
 * has a value. Works with uncontrolled inputs (read via FormData) as well as
 * controlled ones: clearing empties the DOM value and calls `onClear`, so the
 * parent can reset its own state.
 */
const TextField = ({
  id,
  label,
  hint,
  description,
  clearLabel,
  onClear,
  onChange,
  className = "",
  ...inputProps
}: TextFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const controlledValue = inputProps.value;
  const [hasValue, setHasValue] = useState<boolean>(
    () => String(inputProps.value ?? inputProps.defaultValue ?? "").length > 0,
  );

  useEffect(() => {
    if (controlledValue !== undefined) {
      setHasValue(String(controlledValue).length > 0);
    }
  }, [controlledValue]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    setHasValue(event.target.value.length > 0);
    onChange?.(event);
  };

  const handleClear = () => {
    const input = inputRef.current;
    if (!input) return;

    input.value = "";
    setHasValue(false);
    onClear?.();
    input.focus();
  };

  const showClear = hasValue && !inputProps.disabled && !inputProps.readOnly;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="field-label">
        {label}
        {hint && <span className="field-hint">({hint})</span>}
      </label>

      <div className="relative">
        <input
          {...inputProps}
          ref={inputRef}
          id={id}
          onChange={handleChange}
          className={`input pr-10 ${className}`}
        />

        {showClear && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={clearLabel ?? `Clear ${label}`}
            title="Clear"
            className="clear-button anim-fade"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {description && <p className="field-description">{description}</p>}
    </div>
  );
};

export default TextField;
