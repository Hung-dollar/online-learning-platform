const VARIANTS = {
  slate: 'bg-slate-100 text-slate-800 ring-slate-300',
  blue: 'bg-blue-50 text-blue-800 ring-blue-300',
  emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  amber: 'bg-amber-50 text-amber-900 ring-amber-300',
  rose: 'bg-rose-50 text-rose-800 ring-rose-300',
};

export function Badge({ children, variant = 'slate', className = '' }) {
  const tone = VARIANTS[variant] || VARIANTS.slate;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone} ${className}`}
    >
      {children}
    </span>
  );
}
