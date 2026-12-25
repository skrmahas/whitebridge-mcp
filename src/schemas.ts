import { z } from "zod";

export const SEARCH_PLATFORMS = ["linkedin", "facebook", "instagram", "x", "tiktok"] as const;

export const LOOKUP_SECTIONS = [
  "overview",
  "selling",
  "career",
  "leisure",
  "events",
  "adverseMedia",
  "gallery",
  "socialMedia",
  "onlinePresence",
  "dataBreaches"
] as const;

export const lookupIdSchema = z
  .string()
  .trim()
  .min(1, "lookupId is required.")
  .refine((value) => !/[/\\?#\s]/.test(value), {
    message: "lookupId must not contain slashes, query delimiters, fragments, or whitespace."
  })
  .describe("Unique identifier of the WhiteBridge lookup (e.g. UUID returned by create_lookup).");

export const searchCandidatesInputShape = {
  query: z
    .string()
    .trim()
    .min(1, "query is required.")
    .describe("Search term: person name, email, phone number, or social media profile URL."),
  type: z
    .enum(SEARCH_PLATFORMS)
    .describe("Platform to search: linkedin, facebook, instagram, x, or tiktok."),
  next: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Optional pagination cursor returned in a previous search_candidates response.")
};

export const searchCandidatesSchema = z.object(searchCandidatesInputShape);

export const candidateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "candidate.fullName is required.")
    .describe("Full name of the candidate."),
  avatarUrl: z
    .string()
    .url("candidate.avatarUrl must be a valid URL.")
    .optional()
    .describe("Optional profile picture URL (omit if search returned null)."),
  email: z
    .string()
    .email("candidate.email must be a valid email address.")
    .optional()
    .describe("Optional candidate email address."),
  sources: z
    .array(z.string().url("Each entry in candidate.sources must be a valid URL."))
    .min(1, "candidate.sources must contain at least one URL.")
    .describe(
      "URLs describing the person (social media profiles, personal website, etc.). At least one URL is required."
    ),
  fragments: z
    .array(z.string())
    .optional()
    .describe("Short descriptive snippets about the person (e.g. job title, company, location).")
});

export const createLookupInputShape = {
  candidate: candidateSchema
    .optional()
    .describe(
      "Preferred candidate details object (map fullName, fragments, optional avatarUrl, and sources: [url] from search_candidates). Provide either candidate OR candidateId, not both."
    ),
  candidateId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe(
      "DEPRECATED legacy candidate identifier from search_candidates. Prefer candidate instead. Provide either candidateId OR candidate, not both."
    ),
  sections: z
    .array(z.enum(LOOKUP_SECTIONS))
    .min(1, "At least one section is required.")
    .describe(
      "Report sections to generate: overview, selling, career, leisure, events, adverseMedia, gallery, socialMedia, onlinePresence, dataBreaches."
    ),
  webhookUrl: z
    .string()
    .url("webhookUrl must be a valid URL.")
    .optional()
    .describe("Optional webhook URL notified when the lookup finishes."),
  preview: z
    .boolean()
    .optional()
    .describe(
      "If true, runs a basic pre-check with minimal information. If false, creates a full lookup and deducts a credit."
    ),
  metadata: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Optional key-value metadata attached to the lookup.")
};

export const createLookupSchema = z
  .object(createLookupInputShape)
  .superRefine((data, ctx) => {
    const hasCandidate = data.candidate !== undefined;
    const hasCandidateId = data.candidateId !== undefined;
    if (hasCandidate === hasCandidateId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide exactly one of 'candidate' (preferred) or 'candidateId' (deprecated), not both."
      });
    }
  });

export const getLookupInputShape = {
  lookupId: lookupIdSchema
};

export const getLookupDatasourcesInputShape = {
  lookupId: lookupIdSchema
};

export const downloadLookupPdfInputShape = {
  lookupId: lookupIdSchema
};
