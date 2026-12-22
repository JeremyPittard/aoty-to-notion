import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  defaultCoverImage,
  moveToInProgress,
  type NotionListing,
} from "../../services/notion";
import BusyDots from "../busy-dots";
import Modal from "../modal";

/** Picks a random listing, avoiding `exclude` when there is another choice. */
const pickRandom = (listings: NotionListing[], exclude?: string): NotionListing | null => {
  // Skip the placeholder rows that hold the Queue column in place.
  const playable = listings.filter(
    (listing) =>
      listing.artist.trim().toLowerCase() !== "blank to hold column in place",
  );
  const candidates =
    exclude && playable.length > 1
      ? playable.filter((listing) => listing.id !== exclude)
      : playable;

  if (candidates.length === 0) return null;

  // Oldest first. Weight by rank so the oldest is n times as likely as the
  // newest, the second oldest n-1 times, and so on: the pick leans old.
  const oldestFirst = [...candidates].sort((a, b) =>
    a.createdTime.localeCompare(b.createdTime),
  );
  const total = (oldestFirst.length * (oldestFirst.length + 1)) / 2;
  let roll = Math.random() * total;

  for (let index = 0; index < oldestFirst.length; index += 1) {
    roll -= oldestFirst.length - index;
    if (roll < 0) return oldestFirst[index];
  }

  return oldestFirst[oldestFirst.length - 1];
};

/** Keeps the drumroll going at least this long, even if the queue loads sooner. */
const minimumDrumroll = 2000;

const fetchQueue = async (): Promise<NotionListing[]> => {
  const response = await fetch("/api/queue");
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error || `Failed to read the queue (${response.status})`);
  }

  return data.listings as NotionListing[];
};

/**
 * Footer trigger. The pick itself opens in a modal, so the list underneath is
 * only hidden while you are looking at the suggestion. While the queue loads,
 * the page content trembles like a drumroll.
 */
const QueuePicker = () => {
  const [queue, setQueue] = useState<NotionListing[]>([]);
  const [pick, setPick] = useState<NotionListing | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Shakes the page content (not the whole body, which would break the fixed
  // footer and modal) for as long as a pick is loading.
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>("main");
    if (!isLoading || !stage) return;

    stage.classList.add("drumroll");
    return () => stage.classList.remove("drumroll");
  }, [isLoading]);

  const handlePick = async () => {
    setIsLoading(true);
    setError(null);
    setMessage(null);

    try {
      const [listings] = await Promise.all([
        fetchQueue(),
        new Promise((resolve) => window.setTimeout(resolve, minimumDrumroll)),
      ]);
      setQueue(listings);

      const next = pickRandom(listings);
      setPick(next);
      if (!next) setMessage("Your queue is empty.");
    } catch (err) {
      console.error("Queue pick failed:", err);
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const handleReroll = () => {
    const next = pickRandom(queue, pick?.id);
    setPick(next);
    setMessage(queue.length === 1 ? "That's the only album in your queue." : null);
  };

  const handleClose = () => {
    if (isMoving) return;
    setPick(null);
    setMessage(null);
    setError(null);
  };

  const handleMoveToInProgress = async () => {
    if (!pick) return;

    const moved = pick;
    setIsMoving(true);
    setError(null);

    try {
      await moveToInProgress(moved.id);
      // The album has left the queue, so it can't be picked again.
      setQueue((previous) => previous.filter((listing) => listing.id !== moved.id));
      setPick(null);
      setMessage(`Moved "${moved.title}" to In Progress.`);
    } catch (err) {
      console.error("Moving to In Progress failed:", err);
      setError(err instanceof Error ? err.message : "Failed to move the album.");
    } finally {
      setIsMoving(false);
    }
  };

  return (
    <>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-palette-line bg-palette-ink">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-4 px-4 py-3">
          <button
            type="button"
            onClick={() => void handlePick()}
            disabled={isLoading}
            className="text-sm text-palette-muted hover:text-palette-paper disabled:cursor-wait"
          >
            {isLoading ? (
              <>
                Picking
                <BusyDots />
              </>
            ) : (
              "What should I listen to? →"
            )}
          </button>

          {error && !pick && (
            <p role="alert" className="min-w-0 flex-1 truncate text-sm text-red-300">
              {error}
            </p>
          )}

          {message && !pick && !error && (
            <p role="status" className="min-w-0 flex-1 truncate text-sm text-palette-muted">
              {message}
            </p>
          )}
        </div>
      </footer>

      {pick && (
        <Modal
          labelledBy="queue-pick-title"
          panelClassName="max-w-md p-6"
          panelAnimation="anim-pick"
          onClose={handleClose}
        >
          <div className="relative flex flex-col items-center gap-5 text-center">
            <button
              type="button"
              onClick={handleClose}
              disabled={isMoving}
              aria-label="Close"
              title="Close"
              className="absolute -right-2 -top-2 rounded p-1 text-palette-muted hover:text-palette-paper disabled:cursor-wait"
            >
              <X size={20} aria-hidden="true" />
            </button>

            <img
              src={pick.coverImage || defaultCoverImage}
              className="aspect-square w-48 rounded object-cover"
              alt={`${pick.artist} - ${pick.title}`}
            />
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-palette-muted">
                {pick.artist}
              </p>
              <h2
                id="queue-pick-title"
                className="mt-1 text-balance font-serif text-2xl font-medium text-palette-paper"
              >
                {pick.title}
              </h2>
              {pick.year && <p className="mt-2 text-sm text-palette-muted">{pick.year}</p>}
            </div>

            {message && <p className="text-sm text-palette-muted">{message}</p>}

            {error && (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={handleReroll}
                disabled={queue.length <= 1 || isMoving}
                className="btn btn-link"
              >
                Reroll
              </button>
              <button
                type="button"
                onClick={() => void handleMoveToInProgress()}
                disabled={isMoving}
                className="btn btn-primary"
              >
                {isMoving ? (
                  <>
                    Moving
                    <BusyDots />
                  </>
                ) : (
                  "Listen Now"
                )}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};

export default QueuePicker;
