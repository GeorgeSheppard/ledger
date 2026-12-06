import { Menu, type MenuItem } from './Menu';
import { cn } from './cn';

interface MoreButtonProps {
  /** Accessible name, e.g. "Actions for Tesco". */
  label: string;
  items: readonly MenuItem[];
  /**
   * Hide the button until its row (the nearest `group` ancestor) is hovered or has focus. It stays
   * visible on touch screens, which cannot hover, and while its menu is open.
   */
  revealOnHover?: boolean;
  className?: string;
}

/**
 * The three-dots (⋯) button that opens a row's actions menu. Every list row that has a
 * right-click menu offers the same items through this button, so the actions can be found
 * without right-clicking. Keyboard accessible, with a tooltip, via the shared `Menu`.
 */
export function MoreButton({ label, items, revealOnHover, className }: MoreButtonProps) {
  return (
    <Menu
      label={label}
      items={items}
      tooltip="More actions"
      className={className}
      buttonClassName={cn(revealOnHover && REVEAL)}
    />
  );
}

/** Hidden until the row is hovered or focused, but always there on touch and while open. */
const REVEAL =
  'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100';
