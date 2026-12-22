import { useState, type FormEvent } from "react";
import AlbumCard from "../album-card";
import BusyDots from "../busy-dots";
import type { StandardAlbum } from "../../types/album";

type DiscoverItem = {
  album: StandardAlbum;
  score: number;
  reasons: string[];
};

type DiscoverStats = {
  boardArtists: number;
  matchedArtists: number;
  artistsSearched: number;
};

const typeOptions = [
  { value: "album", label: "Album" },
  { value: "ep", label: "EP" },
  { value: "single", label: "Single" },
];

const toDateInput = (date: Date) => date.toISOString().slice(0, 10);

const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return toDateInput(date);
};

const Discover = () => {
  const [from, setFrom] = useState<string>(() => daysAgo(90));
  const [to, setTo] = useState<string>(() => toDateInput(new Date()));
  const [items, setItems] = useState<DiscoverItem[] | null>(null);
  const [stats, setStats] = useState<DiscoverStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string[]>(
    typeOptions.map((option) => option.value),
  );

  const handleTypeToggle = (value: string) => {
    setTypeFilter((previous) =>
      previous.includes(value)
        ? previous.filter((current) => current !== value)
        : [...previous, value],
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    setItems(null);
    setStats(null);

    try {
      const response = await fetch("/api/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, types: typeFilter }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(data?.error || `Search failed (${response.status})`);
      }

      setItems(data.results);
      setStats(data.stats);
    } catch (err) {
      console.error("Discover search failed:", err);
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="discover-from" className="field-label">
              From
            </label>
            <input
              id="discover-from"
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              className="input"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="discover-to" className="field-label">
              To
            </label>
            <input
              id="discover-to"
              type="date"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              className="input"
            />
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="field-label mb-2">Release types</legend>
          <div className="flex flex-wrap gap-2">
            {typeOptions.map((option) => (
              <label className="source-chip" key={option.value}>
                <input
                  type="checkbox"
                  checked={typeFilter.includes(option.value)}
                  onChange={() => handleTypeToggle(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-sm text-palette-muted">
          Looks at artists related to the artists on your Notion board, then keeps
          the release types you picked in this range that aren&apos;t already on it.
        </p>

        <div>
          <button
            type="submit"
            disabled={isLoading || !from || !to || from > to || typeFilter.length === 0}
            className="btn btn-primary"
          >
            {isLoading ? (
              <>
                Searching
                <BusyDots />
              </>
            ) : (
              "Find albums"
            )}
          </button>
        </div>
      </form>

      <section className="mt-10">
        {error && (
          <p role="alert" className="status status-error anim-fade">
            {error}
          </p>
        )}

        {isLoading && (
          <p className="status" role="status">
            This can take a little while while Deezer is searched.
          </p>
        )}

        {stats && (
          <p className="status">
            Checked {stats.artistsSearched} related artists, drawing on{" "}
            {stats.matchedArtists} of your {stats.boardArtists} board artists.
          </p>
        )}

        {items && items.length === 0 && (
          <p className="status">No new albums in that range. Try a wider date range.</p>
        )}

        <div className="flex flex-col">
          {items?.map((item) => (
            <AlbumCard
              key={item.album.id}
              album={item.album}
              note={item.reasons.join(" · ")}
            />
          ))}
        </div>
      </section>
    </>
  );
};

export default Discover;
