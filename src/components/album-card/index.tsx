import { useRef, useState, type FormEvent } from "react";
import type { SentAlbum, StandardAlbum } from "../../types/album";
import {
  sendToNotion,
  type NotionAlbumInput,
  type NotionDuplicate,
} from "../../services/notion";
import DuplicateConfirmation from "../duplicate-confirmation";
import SuccessModal from "../success-modal";

type AlbumCardProps = {
  album?: StandardAlbum;
  skeleton?: boolean;
  onSent?: (album: SentAlbum) => void;
};

const AlbumCard = ({ album, skeleton, onSent }: AlbumCardProps) => {
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [successAction, setSuccessAction] = useState<"sent" | "updated">("sent");
  const [duplicate, setDuplicate] = useState<NotionDuplicate | null>(null);
  const pendingCustomFormRef = useRef<HTMLFormElement | null>(null);

  if (skeleton) {
    return (
      <article className="group grid h-64 max-w-2xl animate-pulse overflow-hidden border-b border-palette-line bg-transparent text-palette-muted">
        <div className="block h-full w-full animate-pulse bg-palette-gray"></div>
      </article>
    );
  }

  if (!album) return null;

  const genres = album.genre || [];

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

  return (
    <article className="group grid h-64 max-w-2xl grid-cols-1 overflow-hidden border-b border-palette-line bg-transparent text-palette-muted md:grid-cols-8">
      <div className="col-span-3 overflow-hidden">
        <img
          src={album.coverImage}
          className="h-52 md:h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105"
          alt={`${album.artist} - ${album.title}`}
          loading="lazy"
        />
      </div>
      <div className="flex flex-col justify-center p-6 col-span-5">
        <small className="mb-4 font-medium">{album.artist}</small>
        <h3 className="text-balance font-serif text-xl font-medium text-palette-paper lg:text-2xl">
          {album.title}
        </h3>
        <p className="my-4 max-w-lg text-pretty text-sm">
          {genres.join(", ") || "Unknown Genre"}
        </p>
        {album.year && (
          <p className="mb-2 text-xs text-palette-muted">{album.year}</p>
        )}
        <div className="mb-4 flex items-center space-x-2">
          <span
            className={`rounded-full px-2 py-1 text-xs ${
              album.source === "discogs"
                ? "bg-palette-gray text-palette-paper"
                : "bg-palette-paper text-palette-ink"
            }`}
          >
            {album.source === "discogs"
              ? "Discogs"
              : album.source === "itunes"
                ? "iTunes"
                : "Deezer"}
          </span>
        </div>
        <div className="mt-auto flex flex-wrap gap-4">
          <button
            onClick={() => void sendAlbum(album)}
            disabled={isSending}
            className="send-custom-link w-fit font-medium text-palette-paper disabled:cursor-wait disabled:opacity-50"
            type="button"
          >
            {isSending ? "Sending..." : "Send It!"}
          </button>
          <button
            onClick={() => setIsCustomModalOpen(true)}
            disabled={isSending}
            className="send-custom-link w-fit font-medium text-palette-muted disabled:opacity-50"
            type="button"
          >
            Edit
          </button>
        </div>
      </div>

      {isCustomModalOpen && (
        <dialog
          open
          aria-labelledby="custom-album-title"
          className="app-modal fixed inset-0 z-10 m-auto w-[calc(100%-2rem)] max-w-md rounded border border-palette-line p-0 shadow-xl"
        >
          <form onSubmit={handleSendCustom} className="flex flex-col gap-4 p-6">
            <div>
              <h2 id="custom-album-title" className="font-serif text-xl font-bold">
                Edit album
              </h2>
              <p className="mt-1 text-sm text-palette-muted">
                Update the details before sending this album to Notion.
              </p>
            </div>

            <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="albumName">
              Album Name
              <input
                id="albumName"
                name="albumName"
                type="text"
                required
                autoFocus
                defaultValue={album.title}
                className="rounded border border-palette-line bg-palette-surface p-2 font-normal text-palette-paper"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="bandName">
              Band Name
              <input
                id="bandName"
                name="bandName"
                type="text"
                required
                defaultValue={album.artist}
                className="rounded border border-palette-line bg-palette-surface p-2 font-normal text-palette-paper"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="year">
              Year
              <input
                id="year"
                name="year"
                type="text"
                inputMode="numeric"
                required
                pattern="[0-9]{4}"
                title="Enter a four-digit year"
                defaultValue={album.year || new Date().getFullYear().toString()}
                className="rounded border border-palette-line bg-palette-surface p-2 font-normal text-palette-paper"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="genre">
              Genre <span className="font-normal text-palette-muted">(optional)</span>
              <input
                id="genre"
                name="genre"
                type="text"
                defaultValue={album.genre?.join(", ")}
                className="rounded border border-palette-line bg-palette-surface p-2 font-normal text-palette-paper"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium" htmlFor="coverImage">
              Album cover URL <span className="font-normal text-palette-muted">(optional)</span>
              <input
                id="coverImage"
                name="coverImage"
                type="url"
                defaultValue={album.coverImage}
                placeholder="https://example.com/cover.jpg"
                className="rounded border border-palette-line p-2 font-normal"
              />
            </label>

            <div className="mt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                disabled={isSending}
                className="rounded border border-palette-line px-4 py-2 hover:bg-palette-surface disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="rounded bg-palette-paper px-4 py-2 text-palette-ink hover:bg-palette-highlight disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSending ? "Sending..." : "Send to Notion"}
              </button>
            </div>
          </form>
        </dialog>
      )}

      <DuplicateConfirmation
        duplicate={duplicate}
        isUpdating={isSending}
        onCancel={() => {
          setDuplicate(null);
          pendingCustomFormRef.current = null;
        }}
        onConfirm={() => void handleConfirmDuplicate()}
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
