const HOURS = Array.from({ length: 24 }, (_, i) => {
  const h = i.toString().padStart(2, '0');
  return `${h}:00`;
});

interface HourPickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
}

export function HourPicker({ value, onChange, className = '', required }: HourPickerProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
      required={required}
    >
      <option value="">--</option>
      {HOURS.map((h) => (
        <option key={h} value={h}>{h}</option>
      ))}
    </select>
  );
}
