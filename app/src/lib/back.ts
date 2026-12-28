// Android back button: the most recently opened overlay closes first.
import { useEffect, useRef } from 'react';

const stack: { current: () => void }[] = [];

export function useBack(active: boolean, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    stack.push(ref);
    return () => void stack.splice(stack.indexOf(ref), 1);
  }, [active]);
}

/** Returns false if there was nothing to close. */
export function goBack(): boolean {
  const top = stack[stack.length - 1];
  top?.current();
  return !!top;
}
