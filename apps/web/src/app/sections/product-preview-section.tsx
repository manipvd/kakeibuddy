import { PRODUCTS } from '@kbuddy/types';

export function ProductPreviewSection() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {PRODUCTS.map((product) => (
        <li key={product.id} className="rounded-surface border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{product.name}</p>
            <span className="status-badge">
              {product.status === 'available' ? 'Available' : 'Coming soon'}
            </span>
          </div>
          <p className="text-sm text-slate-600">{product.tagline}</p>
        </li>
      ))}
    </ul>
  );
}
