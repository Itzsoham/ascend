interface CheckboxLikeToggleProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function CheckboxLikeToggle({ id, checked, onChange, label }: CheckboxLikeToggleProps) {
  return (
    <label htmlFor={id} className="inline-flex items-center gap-2.5 text-sm cursor-pointer">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-primary)] cursor-pointer"
      />
      <span className="text-[var(--text-primary)]">{label}</span>
    </label>
  );
}
