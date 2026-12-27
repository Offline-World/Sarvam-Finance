export const ROLES = ["me", "family", "delivery", "business"] as const;
export type Role = (typeof ROLES)[number];

/** The ones with a tab. Family comes after the hackathon. */
export const SHOWN_ROLES = ["me", "delivery", "business"] as const satisfies readonly Role[];
export type ShownRole = (typeof SHOWN_ROLES)[number];
