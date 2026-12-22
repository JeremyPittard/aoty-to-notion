import { useRef, useState, type FormEvent } from "react";
import type { SentAlbum, StandardAlbum } from "../../types/album";
import { recordTypeLabel, sourceLabels } from "../../types/album";
import {
  sendToNotion,
  type NotionAlbumInput,
  type NotionDuplicate,
} from "../../services/notion";
import BusyDots from "../busy-dots";
import Modal from "../modal";
import TextField from "../text-field";
import DuplicateConfirmation from "../duplicate-confirmation";
import SuccessModal from "../success-modal";

/** "2019-05-17" -> "17 May 2019". Returns undefined for anything else. */
const formatReleaseDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;

  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return undefined;

  return date.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

type AlbumCardProps = {
  album?: StandardAlbum;
  skeleton?: boolean;
  onSent?: (album: SentAlbum) => void;
  /** Optional line explaining why the album is shown, e.g. on Discover. */
  note?: string;
};

const AlbumCard = ({ album, skeleton, onSent, note }: AlbumCardProps) => {
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [successAction, setSuccessAction] = useState<"sent" | "updated">("sent");
  const [duplicate, setDuplicate] = useState<NotionDuplicate | null>(null);
  const pendingCustomFormRef = useRef<HTMLFormElement | null>(null);

  if (skeleton) {
    return (
      <article className="grid animate-pulse grid-cols-[7rem_1fr] gap-5 border-b border-palette-line py-6 sm:grid-cols-[10rem_1fr]">
        <div className="aspect-square w-full rounded bg-palette-gray" />
        <div className="flex flex-col gap-3 pt-2">
          <div className="h-3 w-1/3 rounded bg-palette-gray" />
          <div className="h-6 w-2/3 rounded bg-palette-gray" />
          <div className="h-3 w-1/2 rounded bg-palette-gray" />
        </div>
      </article>
    );
  }

  if (!album) return null;

  const genres = album.genre || [];
  const meta = [formatReleaseDate(album.releaseDate) || album.year, genres.join(", ") || "Unknown Genre"]
    .filter(Boolean)
    .join(" · ");

  const recordSentAlbum = (sentAlbum: NotionAlbumInput) => {
    onSent?.({
      title: sentAlbum.title,
      artist: sentAlbum.artist,
      year: sentAlbum.year || new Date().getFullYear().toString(),
      genre: sentAlbum.genre || [],
      coverImage: sentAlbum.coverImage || album.coverImage,
      source: album.source,
      sentAt: new Date().toISOString(),
    });
  };

  const finishSend = (sentAlbum: NotionAlbumInput, action: "sent" | "updated") => {
    recordSentAlbum(sentAlbum);
    setSuccessAction(action);
    setDuplicate(null);
    setIsCustomModalOpen(false);
    pendingCustomFormRef.current?.reset();
    pendingCustomFormRef.current = null;
    setIsSuccessModalOpen(true);
  };

  const sendAlbum = async (sentAlbum: NotionAlbumInput, form?: HTMLFormElement) => {
    pendingCustomFormRef.current = form ?? null;
    setIsSending(true);

    try {
      const result = await sendToNotion(sentAlbum);
      if (result.outcome === "duplicate") {
        setDuplicate(result);
        return;
      }

      finishSend(result.album, result.outcome === "updated" ? "updated" : "sent");
    } catch (error) {
      console.error("Error sending album to Notion:", error);
      alert("Failed to send to Notion. Check console for details.");
    } finally {
      setIsSending(false);
    }
  };

  const handleSendCustom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const genre = String(formData.get("genre") || "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    await sendAlbum(
      {
        title: String(formData.get("albumName")),
        artist: String(formData.get("bandName")),
        year: String(formData.get("year")),
        genre,
        coverImage: String(formData.get("coverImage") || "").trim() || undefined,
      },
      form,
    );
  };

  const handleConfirmDuplicate = async () => {
    if (!duplicate) return;

    setIsSending(true);
    try {
      const result = await sendToNotion(duplicate.proposed, {
        pageId: duplicate.existing.id,
        expected: duplicate.existing,
      });
      if (result.outcome === "duplicate") {
        setDuplicate(result);
        return;
      }

      finishSend(result.album, "updated");
    } catch (error) {
      console.error("Error updating Notion album:", error);
      alert("Failed to update the Notion listing. Check console for details.");
    } finally {
      setIsSending(false);
    }
  };

  const handleCreateNewDuplicate = async () => {
    if (!duplicate) return;

    setIsSending(true);
    try {
      const result = await sendToNotion(duplicate.proposed, undefined, { force: true });
      if (result.outcome === "duplicate") return;
      finishSend(result.album, "sent");
    } catch (error) {
      console.error("Error creating Notion album:", error);
      alert("Failed to send to Notion. Check console for details.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <article className="anim-card group grid grid-cols-[7rem_1fr] gap-5 border-b border-palette-line py-6 sm:grid-cols-[10rem_1fr]">
      <div className="overflow-hidden rounded">
        <img
          src={album.coverImage}
          className="aspect-square w-full object-cover transition duration-700 ease-out group-hover:scale-105"
          alt={`${album.artist} - ${album.title}`}
          loading="lazy"
        />
      </div>

      <div className="flex min-w-0 flex-col">
        <p className="text-xs font-medium uppercase tracking-wide text-palette-muted">
          {album.artist}
        </p>
        <h3 className="mt-1 text-balance font-serif text-xl font-medium text-palette-paper sm:text-2xl">
          {album.title}
        </h3>
        <p className="mt-2 text-sm text-palette-muted">{meta}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={`badge ${album.source === "discogs" ? "badge-default" : "badge-accent"}`}
          >
            {sourceLabels[album.source]}
          </span>
          {recordTypeLabel(album.recordType) && (
            <span className="badge badge-default">{recordTypeLabel(album.recordType)}</span>
          )}
          {album.trackCount !== undefined && (
            <span className="text-xs text-palette-muted">
              {album.trackCount} {album.trackCount === 1 ? "track" : "tracks"}
            </span>
          )}
        </div>

        {note && <p className="mt-2 text-xs italic text-palette-muted">{note}</p>}

        <div className="mt-auto flex flex-wrap items-center gap-5 pt-4">
          <button
            onClick={() => void sendAlbum(album)}
            disabled={isSending}
            className="btn btn-link"
            type="button"
          >
            {isSending ? (
              <>
                Sending
                <BusyDots />
              </>
            ) : (
              "Send It!"
            )}
          </button>
          <button
            onClick={() => setIsCustomModalOpen(true)}
            disabled={isSending}
            className="btn btn-ghost"
            type="button"
          >
            Edit
          </button>
          {album.url && (
            <a
              href={album.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
            >
              Open on {sourceLabels[album.source]} ↗
            </a>
          )}
        </div>
      </div>

      {isCustomModalOpen && (
        <Modal labelledBy="custom-album-title">
          <form onSubmit={handleSendCustom} className="flex flex-col gap-4 p-6">
            <div>
              <h2 id="custom-album-title" className="font-serif text-xl font-bold">
                Edit album
              </h2>
              <p className="mt-1 text-sm text-palette-muted">
                Update the details before sending this album to Notion.
              </p>
            </div>

            <TextField
              id="albumName"
              name="albumName"
              type="text"
              label="Album Name"
              required
              autoFocus
              defaultValue={album.title}
            />

            <TextField
              id="bandName"
              name="bandName"
              type="text"
              label="Band Name"
              required
              defaultValue={album.artist}
            />

            <TextField
              id="year"
              name="year"
              type="text"
              label="Year"
              inputMode="numeric"
              required
              pattern="[0-9]{4}"
              title="Enter a four-digit year"
              defaultValue={album.year || new Date().getFullYear().toString()}
            />

            <TextField
              id="genre"
              name="genre"
              type="text"
              label="Genre"
              hint="optional"
              defaultValue={album.genre?.join(", ")}
            />

            <TextField
              id="coverImage"
              name="coverImage"
              type="url"
              label="Album cover URL"
              hint="optional"
              defaultValue={album.coverImage}
              placeholder="https://example.com/cover.jpg"
            />

            <div className="mt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                disabled={isSending}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={isSending} className="btn btn-primary">
                {isSending ? (
                  <>
                    Sending
                    <BusyDots />
                  </>
                ) : (
                  "Send to Notion"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <DuplicateConfirmation
        duplicate={duplicate}
        isUpdating={isSending}
        onCancel={() => {
          setDuplicate(null);
          pendingCustomFormRef.current = null;
        }}
        onConfirm={() => void handleConfirmDuplicate()}
        onCreateNew={() => void handleCreateNewDuplicate()}
      />
      <SuccessModal
        isOpen={isSuccessModalOpen}
        action={successAction}
        onClose={() => setIsSuccessModalOpen(false)}
      />
    </article>
  );
};

export default AlbumCard;
