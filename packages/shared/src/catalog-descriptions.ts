// The settings entries whose descriptions tell the classifier when an entry applies.
export const CATALOG_KINDS = ["documentType", "storagePath", "tag", "customProperty"] as const;

export type CatalogKind = (typeof CATALOG_KINDS)[number];

export const DESCRIPTION_AUTHORS = ["human", "ai"] as const;

export type DescriptionAuthor = (typeof DESCRIPTION_AUTHORS)[number];

// "proposed" waits for a person to accept or reject it; only "applied" rows were ever the
// description. "unchanged" marks a check that kept the description, so growth is counted from it.
export const DESCRIPTION_STATUSES = ["applied", "proposed", "rejected", "unchanged"] as const;

export type DescriptionStatus = (typeof DESCRIPTION_STATUSES)[number];
