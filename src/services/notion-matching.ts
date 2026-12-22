/*
 * Fuzzy matching used to spot albums that are already on the Notion board.
 * Pure functions so they can be used on the server and tested on their own.
 */

const editionWords =
  "remaster(?:ed)?|deluxe|edition|version|mono|stereo|expanded|anniversary|bonus|reissue|special|explicit|clean|digital";

// "(2009 Remaster)", "[Deluxe Edition]" and similar bracketed suffixes.
const bracketedEdition = new RegExp(
  `\\s*[(\\[][^)\\]]*\\b(?:${editionWords})\\b[^)\\]]*[)\\]]`,
  "gi",
);

// "- Remastered 2009", "– Deluxe Version" style suffixes.
const dashedEdition = new RegExp(`\\s[-–]\\s.*\\b(?:${editionWords})\\b.*$`, "i");

/** Lowercase, accents removed, "&" as "and", whitespace collapsed. */
const baseKey = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ")
    .trim();

/** Letters and digits only, so punctuation and spacing differences disappear. */
const alphanumeric = (value: string) => value.replace(/[^\p{L}\p{N}]+/gu, "");

export const artistKey = (artist: string) =>
  alphanumeric(baseKey(artist).replace(/^the\s+/, ""));

export const titleKey = (title: string) => {
  let key = baseKey(title);
  key = key.replace(bracketedEdition, "");
  key = key.replace(dashedEdition, "");
  return alphanumeric(key);
};

export const levenshtein = (left: string, right: string): number => {
  if (left === right) return 0;
  if (!left) return right.length;
  if (!right) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + cost,
      );
    }
    previous = current;
  }

  return previous[right.length];
};

// Short keys must match exactly; longer keys can absorb a typo or two.
const allowedDistance = (key: string) =>
  key.length >= 12 ? 2 : key.length >= 6 ? 1 : 0;

const keyDistance = (left: string, right: string): number | null => {
  if (!left || !right) return null;
  const distance = levenshtein(left, right);
  const allowed = Math.min(allowedDistance(left), allowedDistance(right));
  return distance <= allowed ? distance : null;
};

/**
 * Returns how far apart two albums are (0 = same after normalising), or null
 * if they should not be treated as the same album.
 */
export const albumDistance = (
  existing: { artist: string; title: string },
  proposed: { artist: string; title: string },
): number | null => {
  const artistDistance = keyDistance(artistKey(existing.artist), artistKey(proposed.artist));
  if (artistDistance === null) return null;

  const titleDistance = keyDistance(titleKey(existing.title), titleKey(proposed.title));
  if (titleDistance === null) return null;

  return artistDistance + titleDistance;
};
