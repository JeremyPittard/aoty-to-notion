import type { ReactNode } from "react";
import { createPortal } from "react-dom";

type ModalProps = {
  /** id of the element holding the dialog's title. */
  labelledBy: string;
  /** Tailwind classes for the panel: width and padding. */
  panelClassName?: string;
  /** Tailwind z-index class for the backdrop. */
  zIndex?: string;
  /** Animation class for the panel's entrance. */
  panelAnimation?: string;
  /** Called when the backdrop (outside the panel) is clicked. */
  onClose?: () => void;
  children: ReactNode;
};

/**
 * A modal dialog rendered at the end of <body>, so it sits above all page
 * content and is not affected by the stacking or transforms of the card it
 * was opened from. The backdrop blocks clicks to the page underneath.
 */
const Modal = ({
  labelledBy,
  panelClassName = "max-w-md",
  zIndex = "z-[70]",
  panelAnimation = "anim-dialog",
  onClose,
  children,
}: ModalProps) => {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`anim-fade fixed inset-0 ${zIndex} flex items-center justify-center bg-black/60 p-4`}
      onClick={(event) => {
        // Only the backdrop itself, not clicks inside the panel.
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`${panelAnimation} app-modal-panel max-h-[90vh] w-full overflow-y-auto rounded-lg border border-palette-line shadow-2xl ${panelClassName}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
