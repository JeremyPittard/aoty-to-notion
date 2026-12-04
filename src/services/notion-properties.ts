type NotionText = {
  plain_text?: string;
  text?: { content?: string };
};

type NotionTextProperty = {
  title?: NotionText[];
  rich_text?: NotionText[];
};

export const getNotionPropertyText = (property?: NotionTextProperty) => {
  const text = property?.title ?? property?.rich_text ?? [];
  return text
    .map((item) => item.plain_text ?? item.text?.content ?? "")
    .join("")
    .trim();
};
