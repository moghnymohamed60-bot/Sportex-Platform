'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Icon } from './icon';

const Context = createContext<(text: string) => void>(() => undefined);
/** Says shortly that something worked. */
export const useToast = () => useContext(Context);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const show = useCallback((text: string) => setToast({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <Context value={show}>
      {children}
      <div role="status" className="fixed inset-x-4 bottom-6 z-50 flex justify-center">
        {toast && (
          <p className="flex items-center gap-2 rounded-xl bg-navy px-5 py-3 text-sm font-semibold text-white shadow-dialog">
            <Icon name="check" className="size-5 text-lime" />
            {toast.text}
          </p>
        )}
      </div>
    </Context>
  );
}
