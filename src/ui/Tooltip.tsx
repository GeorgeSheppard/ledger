import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { FloatingPanel } from './FloatingPanel';

interface TooltipProps {
  /** Explains what the wrapped control does. Keep it to a sentence or two. */
  content: ReactNode;
  children: ReactElement;
}

/**
 * Shows `content` in a small floating panel while the wrapped control is hovered or focused.
 * The control is described by it for screen readers (`aria-describedby`), and Escape closes it.
 * It floats through `FloatingPanel`, so it is portaled and never clipped.
 */
export function Tooltip({ content, children }: TooltipProps) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <span
      ref={setAnchor}
      className="inline-flex"
      aria-describedby={id}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
    >
      {children}
      {open && (
        <FloatingPanel
          id={id}
          role="tooltip"
          anchor={anchor}
          placement="top"
          dismissOnScroll={false}
          onDismiss={() => setOpen(false)}
          className="pointer-events-none max-w-64 px-2.5 py-1.5 text-[0.8125rem] text-fg"
        >
          {content}
        </FloatingPanel>
      )}
    </span>
  );
}
