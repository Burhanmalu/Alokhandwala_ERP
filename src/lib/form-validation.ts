'use client';

export type FieldErrors = Record<string, string>;

/**
 * Find the nearest scrollable ancestor container (modal body, drawer, or <main> layout).
 * Returns null if the document/window itself is the scroller.
 */
function findScrollableContainer(el: HTMLElement, explicitContainer?: HTMLElement | null): HTMLElement | null {
  if (explicitContainer && explicitContainer.scrollHeight > explicitContainer.clientHeight) {
    return explicitContainer;
  }
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 4) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Locate the first invalid field in `fieldOrder` (or first key in `errors`),
 * scroll its scrollable container (modal, drawer, or page <main>) smoothly so the
 * field and its inline error message are clearly visible above sticky headers / mobile keyboards,
 * and focus the input without jarring browser jumps.
 */
export function scrollToFirstInvalidField(
  errors: FieldErrors,
  fieldOrder?: string[],
  containerEl?: HTMLElement | null
): string | null {
  if (typeof window === 'undefined') return null;

  const keys = fieldOrder && fieldOrder.length > 0
    ? fieldOrder.filter((k) => Boolean(errors[k]))
    : Object.keys(errors).filter((k) => Boolean(errors[k]));

  const firstKey = keys[0] || Object.keys(errors).find((k) => Boolean(errors[k])) || null;
  if (!firstKey) return null;

  // Locate element by data-field, id, or name inside container or document
  const scope: ParentNode = containerEl || document;
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(firstKey) : firstKey;
  const target =
    (scope.querySelector(`[data-field="${escaped}"]`) as HTMLElement | null) ||
    (scope.querySelector(`#${escaped}`) as HTMLElement | null) ||
    (scope.querySelector(`[name="${escaped}"]`) as HTMLElement | null);

  if (!target) return firstKey;

  const scroller = findScrollableContainer(target, containerEl);
  const headerOffset = 88; // Clears sticky modal/page headers and leaves room for error text

  if (scroller) {
    const scrollerRect = scroller.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const relativeTop = targetRect.top - scrollerRect.top + scroller.scrollTop;
    const desiredTop = Math.max(0, relativeTop - headerOffset);
    scroller.scrollTo({ top: desiredTop, behavior: 'smooth' });
  } else {
    target.style.scrollMarginTop = `${headerOffset}px`;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Focus the input/select/textarea inside or on target after smooth scroll begins
  const focusable = target.matches('input, select, textarea, button')
    ? target
    : (target.querySelector('input, select, textarea, button') as HTMLElement | null);

  if (focusable && typeof focusable.focus === 'function') {
    setTimeout(() => {
      try {
        focusable.focus({ preventScroll: true });
      } catch {
        focusable.focus();
      }
    }, 120);
  }

  return firstKey;
}

/**
 * Helper to return consistent Tailwind border classes for valid vs invalid inputs.
 */
export function getFieldBorderClass(hasError: boolean, validClass = 'border-[#d6c7b2] focus:border-[#8f6541]'): string {
  return hasError
    ? 'border-rose-500 ring-1 ring-rose-300 focus:border-rose-600 focus:ring-rose-400 bg-rose-50/30'
    : validClass;
}
