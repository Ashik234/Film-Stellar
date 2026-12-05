import { useState, type ReactNode } from 'react';

/** Fixed-row-height virtual list: renders only the rows in view (people lists run to thousands). */
export function VirtualList<T>({
  items,
  rowHeight,
  height,
  render,
  label,
}: {
  items: T[];
  rowHeight: number;
  height: number;
  render: (item: T, index: number) => ReactNode;
  label: string;
}) {
  const [top, setTop] = useState(0);
  const first = Math.max(0, Math.floor(top / rowHeight) - 4);
  const last = Math.min(items.length, Math.ceil((top + height) / rowHeight) + 4);
  const h = Math.min(height, items.length * rowHeight);
  return (
    <div
      className="vlist"
      style={{ height: h }}
      role="list"
      aria-label={label}
      onScroll={(e) => setTop((e.target as HTMLDivElement).scrollTop)}
    >
      <div style={{ height: items.length * rowHeight, position: 'relative' }}>
        {items.slice(first, last).map((item, k) => (
          <div
            key={first + k}
            role="listitem"
            style={{ position: 'absolute', top: (first + k) * rowHeight, left: 0, right: 0, height: rowHeight }}
          >
            {render(item, first + k)}
          </div>
        ))}
      </div>
    </div>
  );
}
