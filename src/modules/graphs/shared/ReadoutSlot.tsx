import type { ReactNode } from 'react';

/**
 * Fixed-height home for a graph's hover values. The height never depends on
 * the content (long readouts scroll), so showing or clearing a readout can
 * never move the graph and make the pointer miss it.
 */
export const READOUT_SLOT_CLASS = 'h-14 overflow-y-auto text-xs text-muted';

export function ReadoutSlot({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`${READOUT_SLOT_CLASS} ${className}`.trim()} aria-live="off">
      {children}
    </div>
  );
}
