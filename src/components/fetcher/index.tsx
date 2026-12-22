import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, Menu } from "lucide-react";
import {
  searchSources,
  sourceLabels,
  type StandardAlbum,
  type PaginationInfo,
  type SearchOptions,
  type SentAlbum,
  type SearchSource,
} from "../../types/album";
import {
  defaultCoverImage,
  sendToNotion,
  type NotionAlbumInput,
  type NotionDuplicate,
} from "../../services/notion";
import AlbumCard from "../album-card";
import DuplicateConfirmation from "../duplicate-confirmation";
import BusyDots from "../busy-dots";
import Modal from "../modal";
import TextField from "../text-field";
import SuccessModal from "../success-modal";

const sentAlbumsStorageKey = "aoty-sent-albums";
const resultsPerPage = 20;
const sortByReleaseYear = (albums: StandardAlbum[]) =>
  [...albums].sort(
    (albumA, albumB) =>
      (Number(albumB.year) || 0) - (Number(albumA.year) || 0),
  );

const FetchForm = () => {
  const [albumTitle, setAlbumTitle] = useState<string>("");
  const [albums, setAlbums] = useState<StandardAlbum[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [sources, setSources] = useState<SearchSource[]>(["deezer"]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isSendingCustom, setIsSendingCustom] = useState(false);
  const [isSentAlbumsModalOpen, setIsSentAlbumsModalOpen] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [successAction, setSuccessAction] = useState<"sent" | "updated">("sent");
  const [duplicate, setDuplicate] = useState<NotionDuplicate | null>(null);
  const [isExportingNotionList, setIsExportingNotionList] = useState(false);
  const pendingCustomFormRef = useRef<HTMLFormElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isLoadingRef = useRef(false);
  const [sentAlbums, setSentAlbums] = useState<SentAlbum[]>(() => {
    if (typeof window === "undefined") return [];

    try {
      const storedAlbums = window.localStorage.getItem(sentAlbumsStorageKey);
      const parsedAlbums = storedAlbums ? JSON.parse(storedAlbums) : [];
      return Array.isArray(parsedAlbums) ? parsedAlbums : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    window.localStorage.setItem(
      sentAlbumsStorageKey,
      JSON.stringify(sentAlbums),
    );
  }, [sentAlbums]);

  const handleExportNotionList = async () => {
    setIsExportingNotionList(true);

    try {
      const response = await fetch("/api/notion-export");

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || "Failed to export the Notion list.");
      }

      const fileUrl = URL.createObjectURL(await response.blob());
      const downloadLink = document.createElement("a");
      downloadLink.href = fileUrl;
      downloadLink.download = "aoty-albums.md";
      document.body.append(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (exportError) {
      console.error("Notion export failed:", exportError);
      window.alert(
        exportError instanceof Error
          ? exportError.message
          : "Failed to export the Notion list.",
      );
    } finally {
      setIsExportingNotionList(false);
    }
  };

  const fetchSearchResults = async (payload: {
    albumName: string;
    sources?: SearchSource[];
    page?: number;
    perPage?: number;
  }) => {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(errorData.error || `Request failed with status ${res.status}`);
    }

    const data = await res.json();
    return { albums: data.albums, pagination: data.pagination };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isLoadingRef.current) return;

    isLoadingRef.current = true;
    setIsLoading(true);
    setAlbums(null);
    setPagination(null);
    setCurrentPage(1);
    setError(null);

    try {
      const data = await fetchSearchResults({
        albumName: albumTitle,
        sources,
        page: 1,
        perPage: resultsPerPage,
      });
      setAlbums(data.albums);
      setPagination(data.pagination);
    } catch (err) {
      console.error("Search failed:", err);
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  };

  const loadNextPage = async () => {
    if (
      isLoadingRef.current ||
      !pagination ||
      currentPage >= pagination.totalPages
    ) {
      return;
    }

    isLoadingRef.current = true;
    setIsLoading(true);
    setError(null);

    const searchOptions: SearchOptions = {
      sources,
      page: currentPage + 1,
      perPage: resultsPerPage,
    };

    try {
      const data = await fetchSearchResults({
        albumName: albumTitle,
        ...searchOptions,
      });
      setAlbums((previousAlbums) => {
        const existingIds = new Set(previousAlbums?.map((album) => album.id));
        return sortByReleaseYear([
          ...(previousAlbums ?? []),
          ...data.albums.filter((album: StandardAlbum) => !existingIds.has(album.id)),
        ]);
      });
      setCurrentPage((page) => page + 1);
      setPagination(data.pagination);
    } catch (err) {
      console.error("Loading more albums failed:", err);
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !albums || !pagination || currentPage >= pagination.totalPages || isLoading || error) {
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void loadNextPage();
    }, { rootMargin: "300px" });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [albums, currentPage, error, isLoading, pagination]);

  const handleSourceToggle = (source: SearchSource) => {
    setSources((previousSources) =>
      previousSources.includes(source)
        ? previousSources.filter((currentSource) => currentSource !== source)
        : [...previousSources, source],
    );
  };

  const finishCustomSend = (
    album: NotionAlbumInput,
    action: "sent" | "updated",
  ) => {
    setSentAlbums((previousAlbums) => [
      ...previousAlbums,
      {
        title: album.title,
        artist: album.artist,
        year: album.year || new Date().getFullYear().toString(),
        genre: album.genre || [],
        coverImage: album.coverImage || defaultCoverImage,
        sentAt: new Date().toISOString(),
      },
    ]);
    setSuccessAction(action);
    setDuplicate(null);
    setIsCustomModalOpen(false);
    pendingCustomFormRef.current?.reset();
    pendingCustomFormRef.current = null;
    setIsSuccessModalOpen(true);
  };

  const handleSendCustom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const album: NotionAlbumInput = {
      title: String(formData.get("customAlbumName")),
      artist: String(formData.get("customBandName")),
      year: String(formData.get("customYear")),
      genre: String(formData.get("customGenre") || "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      coverImage: String(formData.get("customCoverImage") || "").trim() || undefined,
    };

    pendingCustomFormRef.current = form;
    setIsSendingCustom(true);
    try {
      const result = await sendToNotion(album);
      if (result.outcome === "duplicate") {
        setDuplicate(result);
        return;
      }
      finishCustomSend(result.album, "sent");
    } catch (err) {
      console.error("Error sending custom album to Notion:", err);
      alert("Failed to send to Notion. Check console for details.");
    } finally {
      setIsSendingCustom(false);
    }
  };

  const handleConfirmDuplicate = async () => {
    if (!duplicate) return;

    setIsSendingCustom(true);
    try {
      const result = await sendToNotion(duplicate.proposed, {
        pageId: duplicate.existing.id,
        expected: duplicate.existing,
      });
      if (result.outcome === "duplicate") {
        setDuplicate(result);
        return;
      }
      finishCustomSend(result.album, "updated");
    } catch (err) {
      console.error("Error updating Notion album:", err);
      alert("Failed to update the Notion listing. Check console for details.");
    } finally {
      setIsSendingCustom(false);
    }
  };

  const handleCreateNewDuplicate = async () => {
    if (!duplicate) return;

    setIsSendingCustom(true);
    try {
      const result = await sendToNotion(duplicate.proposed, undefined, { force: true });
      if (result.outcome === "duplicate") return;
      finishCustomSend(result.album, "sent");
    } catch (err) {
      console.error("Error creating Notion album:", err);
      alert("Failed to send to Notion. Check console for details.");
    } finally {
      setIsSendingCustom(false);
    }
  };

  return (
    <>
      <section>
        <form onSubmit={handleSubmit} role="search" className="flex flex-col gap-6">
          <TextField
            id="name"
            name="name"
            type="text"
            label="Enter an album title"
            clearLabel="Clear album title"
            onChange={(e) => setAlbumTitle(e.target.value)}
            onClear={() => setAlbumTitle("")}
          />

          <fieldset className="flex flex-col gap-2">
            <legend className="field-label mb-2">Search sources</legend>
            <div className="flex flex-wrap gap-2">
              {searchSources.map((source) => (
                <label className="source-chip" key={source}>
                  <input
                    type="checkbox"
                    checked={sources.includes(source)}
                    onChange={() => handleSourceToggle(source)}
                    className="sr-only"
                  />
                  {sourceLabels[source]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-6">
            <button
              type="submit"
              disabled={sources.length === 0 || isLoading}
              className="btn btn-primary"
            >
              {isLoading ? (
                <>
                  Searching
                  <BusyDots />
                </>
              ) : (
                "Search"
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              className="btn btn-link"
            >
              Send Custom
            </button>
          </div>
        </form>
      </section>

      {isCustomModalOpen && (
        <Modal labelledBy="global-custom-album-title">
          <form onSubmit={handleSendCustom} className="flex flex-col gap-4 p-6">
            <div>
              <h2 id="global-custom-album-title" className="font-serif text-xl font-bold">
                Send a custom album
              </h2>
              <p className="mt-1 text-sm text-palette-muted">
                Add the details for an album that was not found in search.
              </p>
            </div>

            <TextField
              id="customAlbumName"
              name="customAlbumName"
              type="text"
              label="Album Name"
              required
              autoFocus
            />

            <TextField
              id="customBandName"
              name="customBandName"
              type="text"
              label="Band Name"
              required
            />

            <TextField
              id="customYear"
              name="customYear"
              type="text"
              label="Year"
              inputMode="numeric"
              required
              pattern="[0-9]{4}"
              title="Enter a four-digit year"
            />

            <TextField
              id="customGenre"
              name="customGenre"
              type="text"
              label="Genre"
              hint="optional"
            />

            <TextField
              id="customCoverImage"
              name="customCoverImage"
              type="url"
              label="Album cover URL"
              hint="optional"
              placeholder="https://example.com/cover.jpg"
              description="Leave blank to use placeholder cover."
            />

            <div className="mt-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                disabled={isSendingCustom}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={isSendingCustom} className="btn btn-primary">
                {isSendingCustom ? (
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

      <div className="fixed right-4 top-4 z-10 flex gap-2" role="toolbar" aria-label="Album list actions">
        <button
          type="button"
          onClick={() => void handleExportNotionList()}
          disabled={isExportingNotionList}
          aria-busy={isExportingNotionList}
          aria-label={isExportingNotionList ? "Exporting album list" : "Download album list as Markdown"}
          title={isExportingNotionList ? "Exporting album list" : "Download album list as Markdown"}
          className="btn btn-icon disabled:cursor-wait"
        >
          <Download size={22} aria-hidden="true" />
        </button>

        {sentAlbums.length > 0 && !isSentAlbumsModalOpen && (
          <button
            type="button"
            onClick={() => setIsSentAlbumsModalOpen(true)}
            aria-label={`Review sent albums (${sentAlbums.length})`}
            title={`Review sent albums (${sentAlbums.length})`}
            className="btn btn-icon anim-pop"
          >
            <Menu size={22} aria-hidden="true" />
          </button>
        )}
      </div>

      <section className="mt-10">
        <div className="flex flex-col">
          {isLoading && !albums ? <AlbumCard skeleton={true} /> : null}
          {albums?.map((album: StandardAlbum) => (
            <AlbumCard
              album={album}
              key={album.id}
              onSent={(sentAlbum) =>
                setSentAlbums((previousAlbums) => [...previousAlbums, sentAlbum])
              }
            />
          ))}

          {albums && albums.length === 0 && !isLoading && (
            <p className="status">No albums found. Try adjusting your search query.</p>
          )}

          {error && (
            <div role="alert" className="status status-error anim-fade">
              <p>{error}</p>
              {albums && pagination && currentPage < pagination.totalPages && (
                <button
                  type="button"
                  onClick={() => void loadNextPage()}
                  className="btn btn-link mt-2"
                >
                  Retry loading albums
                </button>
              )}
            </div>
          )}

          {isLoading && albums && (
            <p className="status" role="status">
              Loading more albums...
            </p>
          )}

          {albums && pagination && currentPage < pagination.totalPages && (
            <div ref={sentinelRef} aria-hidden="true" className="h-1" />
          )}
        </div>
      </section>

      <>
        <button
          type="button"
          aria-label="Close sent albums"
          onClick={() => setIsSentAlbumsModalOpen(false)}
          className={`drawer-backdrop ${isSentAlbumsModalOpen ? "is-open" : ""}`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-labelledby="sent-albums-title"
          className={`drawer w-fit ${isSentAlbumsModalOpen ? "is-open" : ""}`}
        >
          <div className="flex items-center justify-between gap-4 p-6">
            <h2 id="sent-albums-title" className="font-serif text-xl font-bold">
              Sent albums ({sentAlbums.length})
            </h2>
            <button
              type="button"
              onClick={() => setIsSentAlbumsModalOpen(false)}
              className="btn btn-ghost"
            >
              Close
            </button>
          </div>

          <div className="flex-1 overflow-x-auto bg-palette-surface p-6">
            <div className="grid w-max auto-cols-[minmax(18rem,22rem)] grid-flow-col grid-rows-6 gap-4">
              {sentAlbums.map((sentAlbum, index) => (
                <article key={`${sentAlbum.sentAt}-${index}`} className="flex min-h-24 gap-4 pb-4">
                  <img
                    src={sentAlbum.coverImage || defaultCoverImage}
                    alt={`${sentAlbum.artist} - ${sentAlbum.title}`}
                    className="h-20 w-20 shrink-0 rounded object-cover"
                    loading="lazy"
                  />
                  <div className="min-w-0">
                    <h3 className="font-serif font-semibold text-palette-paper">
                      {sentAlbum.title}
                    </h3>
                    <p className="text-sm text-palette-muted">
                      {sentAlbum.artist} ({sentAlbum.year})
                    </p>
                    <p className="mt-1 text-sm text-palette-muted">
                      {sentAlbum.genre.join(", ") || "Unknown Genre"}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="flex justify-end p-6">
            <button
              type="button"
              onClick={() => {
                setSentAlbums([]);
                setIsSentAlbumsModalOpen(false);
              }}
              className="btn btn-ghost"
            >
              Clear history
            </button>
          </div>
        </aside>
      </>

      <DuplicateConfirmation
        duplicate={duplicate}
        isUpdating={isSendingCustom}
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
    </>
  );
};

export default FetchForm;
