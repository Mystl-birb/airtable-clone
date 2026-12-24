import { useEffect, useState } from 'react';

// Returns `value`, but only after it has stopped changing for `delay` ms. Typing "untitled" quickly = one
// search for "untitled" instead of eight (u, un, unt, ...). Each new value cancels the previous timer
// (the effect's cleanup runs before the next effect). Python comparison: a debounce decorator around a callback.
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}