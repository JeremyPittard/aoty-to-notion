import type { NotionDuplicate } from "../../services/notion";
import BusyDots from "../busy-dots";
import Modal from "../modal";

type DuplicateConfirmationProps = {
  duplicate: NotionDuplicate | null;
  isUpdating: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  /** Creates a new Notion entry even though a similar one exists. */
  onCreateNew: () => void;
};

type ComparisonRow = {
  label: string;
  existing: string;
  proposed: string;
  willReplace?: boolean;
};

const DuplicateConfirmation = ({
  duplicate,
  isUpdating,
  onCancel,
  onConfirm,
  onCreateNew,
}: DuplicateConfirmationProps) => {
  if (!duplicate) return null;

  const { existing, proposed } = duplicate;
  const rows: ComparisonRow[] = [
    {
      label: "Board column",
      existing: existing.status || "Not set",
      proposed: "Unchanged",
      willReplace: false,
    },
    { label: "Artist", existing: existing.artist, proposed: proposed.artist },
    { label: "Album", existing: existing.title, proposed: proposed.title },
    {
      label: "Notion page name",
      existing: existing.name || "Not set",
      proposed: `${proposed.artist} - ${proposed.title}`,
    },
    {
      label: "Year",
      existing: existing.year || "Not set",
      proposed: proposed.year || "Keep current",
      willReplace: Boolean(proposed.year && proposed.year !== existing.year),
    },
    {
      label: "Genre",
      existing: existing.genre || "Unknown",
      proposed: proposed.genre?.join(", ") || "Keep current",
      willReplace: Boolean(
        proposed.genre?.length && proposed.genre.join(", ") !== existing.genre
      ),
    },
    {
      label: "Cover image URL",
      existing: existing.coverImage || "Not set",
      proposed: proposed.coverImage || "Keep current cover",
      willReplace: Boolean(
        proposed.coverImage && proposed.coverImage !== existing.coverImage,
      ),
    },
  ];
  const hasChanges = rows.some(
    (row) => row.willReplace ?? row.existing !== row.proposed,
  );

  return (
    <Modal
      labelledBy="duplicate-confirmation-title"
      panelClassName="max-w-3xl p-6"
      zIndex="z-[60]"
    >
        <h2 id="duplicate-confirmation-title" className="font-serif text-xl font-bold">
          {hasChanges ? "Album already exists" : "Album already in Notion"}
        </h2>
        <p className="mt-2 text-sm text-palette-muted">
          {hasChanges
            ? "Review current and proposed values. Fields marked Replace will be overwritten. The board column will stay unchanged."
            : "No new information to apply. Existing listing will stay unchanged."}
        </p>

        <div className="mt-5 overflow-x-auto">
          <div className="min-w-[34rem]">
            <div className="grid grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-palette-line pb-2 text-xs font-semibold uppercase tracking-wide text-palette-muted">
              <span>Field</span>
              <span>Current listing</span>
              <span>New information</span>
            </div>
            {rows.map((row) => {
              const willReplace = row.willReplace ?? row.existing !== row.proposed;
              return (
                <div
                  key={row.label}
                  className="grid grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-palette-line py-3 text-sm"
                >
                  <div>
                    <span className="font-medium">{row.label}</span>
                    <span
                      className={`mt-1 block text-xs ${
                        willReplace ? "text-amber-300" : "text-palette-muted"
                      }`}
                    >
                      {willReplace ? "Replace" : "No change"}
                    </span>
                  </div>
                  <span className="break-words text-palette-muted">{row.existing}</span>
                  <span className="break-words text-palette-paper">{row.proposed}</span>
                </div>
              );
            })}
          </div>
        </div>

        <p className="mt-4 text-xs text-palette-muted">
          {hasChanges
            ? "Confirming overwrites changed fields shown above. Fields marked No change and other Notion fields stay unchanged."
            : "No fields will be overwritten."}
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isUpdating}
            className="btn btn-secondary"
          >
            {hasChanges ? "Cancel" : "Done"}
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            disabled={isUpdating}
            className="btn btn-secondary"
          >
            Create new entry anyway
          </button>
          {hasChanges && (
            <button
              type="button"
              onClick={onConfirm}
              disabled={isUpdating}
              className="btn btn-primary"
            >
              {isUpdating ? (
                <>
                  Updating
                  <BusyDots />
                </>
              ) : (
                "Update listing"
              )}
            </button>
          )}
        </div>
    </Modal>
  );
};

export default DuplicateConfirmation;
