import { type ReactNode, useEffect, useRef } from 'react';

interface Props {
  open: boolean;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose?: () => void;
}

/** NES.css dialog on top of the native <dialog> (focus trap and Esc for free). */
export function Dialog({ open, title, children, actions, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="nes-dialog is-rounded pixel-dialog" onClose={onClose} onCancel={onClose}>
      <h2 className="title">{title}</h2>
      <div className="dialog-body">{children}</div>
      <menu className="dialog-menu">{actions}</menu>
    </dialog>
  );
}
