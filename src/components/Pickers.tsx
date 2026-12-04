import { COLOR_SWATCHES, Icon, ICON_NAMES } from './Icon';
import { clsx } from './ui';

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {COLOR_SWATCHES.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={clsx('h-7 w-7 rounded-full border-2 transition', value === c ? 'scale-110 border-ink' : 'border-transparent')} style={{ background: c }} aria-label={c} />
      ))}
    </div>
  );
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (v: string) => void; color?: string }) {
  return (
    <div className="grid max-h-36 grid-cols-8 gap-1 overflow-y-auto rounded-xl border border-line p-2 sm:grid-cols-11">
      {ICON_NAMES.map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} className={clsx('flex h-8 w-8 items-center justify-center rounded-lg transition', value === n ? 'bg-primary text-white' : 'hover:bg-latte/60')} style={value === n ? undefined : { color }} title={n}>
          <Icon name={n} size={16} />
        </button>
      ))}
    </div>
  );
}
