export function Spinner({ size = 'md', label = '' }) {
  const sizes = {
    sm: 'h-4 w-4 border-2',
    md: 'h-7 w-7 border-2',
    lg: 'h-10 w-10 border-3',
  };
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-6">
      <div
        className={`${sizes[size] || sizes.md} animate-spin rounded-full border-blue-200 border-t-blue-700`}
        role="status"
        aria-label={label || 'Đang tải'}
      />
      {label ? <p className="text-sm text-slate-600">{label}</p> : null}
    </div>
  );
}
