import { Check } from 'lucide-react';

interface ChipSelectProps {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

export function ChipSelect({ label, options, selected, onChange }: ChipSelectProps) {
  const toggle = (item: string) => {
    if (selected.includes(item)) {
      onChange(selected.filter((x) => x !== item));
    } else {
      onChange([...selected, item]);
    }
  };

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(opt)}
            className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-full border px-4 text-14 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              active
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-line bg-surface text-ink hover:bg-bg'
            }`}
          >
            {active && <Check className="h-4 w-4" aria-hidden="true" />}
            <span>{opt}</span>
          </button>
        );
      })}
    </div>
  );
}
