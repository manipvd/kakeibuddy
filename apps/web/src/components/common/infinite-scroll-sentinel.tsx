'use client';

import { useEffect, useRef } from 'react';

/**
 * Sentinel for infinite scroll inside a max-height container: place it after the list items
 * and it fires onLoadMore whenever it becomes visible. The observer re-arms whenever
 * `itemsCount` changes, so lists shorter than the container keep filling until exhausted.
 */
export function InfiniteScrollSentinel({
  onLoadMore,
  hasMore,
  isLoading,
  itemsCount,
  endLabel = "You've reached the end",
}: {
  onLoadMore: () => void;
  hasMore: boolean;
  isLoading: boolean;
  itemsCount: number;
  endLabel?: string;
}) {
  const callbackRef = useRef(onLoadMore);
  callbackRef.current = onLoadMore;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hasMore || isLoading) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) callbackRef.current();
      },
      { rootMargin: '240px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoading, itemsCount]);

  if (!hasMore) {
    return itemsCount > 0 ? (
      <p className="py-3 text-center text-xs text-slate-400">{endLabel}</p>
    ) : null;
  }
  return (
    <div ref={ref} role="status" className="py-3 text-center text-xs text-slate-400">
      {isLoading ? 'Loading more…' : 'Scroll for more'}
    </div>
  );
}
