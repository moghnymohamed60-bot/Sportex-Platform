'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/** Asks before something that matters. Escape and the backdrop close it. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    // The backdrop is part of the dialog element. Escape does the same for the keyboard.
    <dialog
      ref={ref}
      aria-labelledby={id}
      className="m-auto max-h-[90dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-card bg-white text-navy shadow-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="p-6">
        <h2 id={id} className="mb-2 text-xl font-bold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
