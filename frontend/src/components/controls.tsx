/* Majhni skupni kontrolniki: stikalo in izbira ene od nekaj moznosti. */

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Dostopno ime stikala (bere ga bralnik zaslona). */
  label: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled = false }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-[38px] shrink-0 cursor-pointer rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? "border-accent/60 bg-accent/30" : "border-line-strong bg-space-700"
      }`}
    >
      <span
        className={`absolute top-[2px] h-4 w-4 rounded-full transition-all ${
          checked ? "left-[18px] bg-accent" : "left-[2px] bg-ink-dim"
        }`}
      />
    </button>
  );
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  /** Dostopno ime skupine. */
  label: string;
  size?: "sm" | "md";
}

export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-[10px] border border-line bg-space-950/60 p-[3px]"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={`cursor-pointer rounded-[7px] font-medium transition-colors ${
              size === "sm" ? "h-6 px-2.5 text-[11px]" : "h-7 px-3 text-[12px]"
            } ${selected ? "bg-space-600 text-ink shadow-sm" : "text-ink-dim hover:text-ink"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
