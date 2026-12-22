import { CheckCircle2 } from "lucide-react";
import Modal from "../modal";

type SuccessModalProps = {
  isOpen: boolean;
  action?: "sent" | "updated";
  onClose: () => void;
};

const SuccessModal = ({ isOpen, action = "sent", onClose }: SuccessModalProps) => {
  if (!isOpen) return null;

  return (
    <Modal labelledBy="success-modal-title" panelClassName="max-w-sm p-6 text-left">
      <div className="flex items-center gap-3">
        <CheckCircle2
          className="anim-pop shrink-0 text-palette-paper"
          size={36}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <h2 id="success-modal-title" className="font-serif text-xl font-bold">
          {action === "updated" ? "Listing updated" : "Sent to Notion"}
        </h2>
      </div>
      <p className="mt-4 text-sm text-palette-muted">
        {action === "updated"
          ? "The existing album listing was updated successfully."
          : "The album was added successfully to your Notion board."}
      </p>
      <button
        type="button"
        onClick={onClose}
        autoFocus
        className="btn btn-primary mt-6 w-full"
      >
        Done
      </button>
    </Modal>
  );
};

export default SuccessModal;
