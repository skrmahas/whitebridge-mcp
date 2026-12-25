export type SearchPlatform = "linkedin" | "facebook" | "instagram" | "x" | "tiktok";

export type LookupSection =
  | "overview"
  | "selling"
  | "career"
  | "leisure"
  | "events"
  | "adverseMedia"
  | "gallery"
  | "socialMedia"
  | "onlinePresence"
  | "dataBreaches";

export interface ActivePlan {
  planId: string;
  status: string;
  expiresAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  createdAt: string;
  credits: number;
  customFields?: Record<string, unknown>;
  activePlans?: ActivePlan[];
}

export interface SearchCandidateResult {
  candidateId?: string;
  avatarUrl?: string | null;
  fullName: string;
  url: string;
  fragments?: string[];
}

export interface SearchCandidatesResponse {
  results: SearchCandidateResult[];
  next?: string | null;
  status: string;
}

export interface CreateLookupCandidate {
  fullName: string;
  avatarUrl?: string;
  email?: string;
  sources: string[];
  fragments?: string[];
}

export interface CreateLookupRequest {
  candidateId?: string;
  candidate?: CreateLookupCandidate;
  sections: LookupSection[];
  webhookUrl?: string;
  preview?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CreateLookupResponse {
  lookupId: string;
}

export interface LookupCandidate {
  avatarUrl?: string;
  fullName: string;
  email?: string | null;
  sources: string[];
}

export interface Language {
  language: string;
  proficiency: string;
}

export interface Experience {
  title: string;
  company: string;
  companySizeFrom?: number;
  companySizeTo?: number;
  companyFoundedDate?: string;
  companyFundingTotal?: number;
  companyFundingRounds?: number;
  companyIpoStatus?: string;
  companyStockSymbol?: string;
  industry?: string;
  dateFrom?: string;
  dateTo?: string;
  location?: string;
  description?: string;
  imageUrl?: string;
  estimatedSalaryRangeFrom?: number;
  estimatedSalaryRangeTo?: number;
}

export interface School {
  title: string;
  subtitle?: string;
  dateFrom?: string;
  dateTo?: string;
  /** Documented in schema table. */
  imageUrl?: string;
  /** Appears in published API example response. */
  logoUrl?: string;
}

export interface SimilarPerson {
  imageUrl?: string;
  name: string;
  headline?: string;
  reason?: string;
}

export interface Photo {
  thumbnailUrl: string;
  imageUrl: string;
  sourceUrl: string;
}

export interface KeyValue {
  key: string;
  value: string;
}

export interface BrandPreference {
  imageUrl: string;
  brand: string;
  evidence?: string;
}

export interface Hobby {
  title: string;
  description?: string;
  imageUrl?: string;
  source?: string;
}

export interface EventItem {
  imageUrl?: string;
  title: string;
  description?: string;
  date?: string;
  source?: string;
}

export interface DataBreach {
  email: string;
  domain: string;
  title: string;
  description: string;
  date: string;
  attributes: string[];
}

export interface AdverseMediaResult {
  categories: string[];
  reason: string;
  source: string;
  title?: string;
  imageUrl?: string;
  date?: string;
}

export interface TimelineEvent {
  firstLoginAt: string;
  lastLoginAt: string;
  name: string;
  logoUrl: string;
}

export interface SocialMediaActivity {
  name: string;
  avatarUrl: string;
  logoUrl: string;
  attributes: KeyValue[];
}

export interface PlatformAccount {
  name: string;
  category: string;
  logoUrl: string;
}

export interface OnlinePresence {
  timeline: TimelineEvent[];
  activity: SocialMediaActivity[];
  accounts: PlatformAccount[];
}

export interface BrandSafetyAnalysisProperties {
  flagged: boolean;
  source: string | null;
}

export interface BrandSafetyAnalysis {
  adultContent: BrandSafetyAnalysisProperties;
  alcohol: BrandSafetyAnalysisProperties;
  crimeRelatedContent: BrandSafetyAnalysisProperties;
  offensiveContent: BrandSafetyAnalysisProperties;
  politicalContent: BrandSafetyAnalysisProperties;
  pranks: BrandSafetyAnalysisProperties;
  religiousContent: BrandSafetyAnalysisProperties;
  toxicContent: BrandSafetyAnalysisProperties;
}

export interface FamousFollowing {
  followerCount: number;
  name: string;
  imageUrl: string;
  link: string;
}

export interface MaleFemaleSplit {
  female: number;
  male: number;
}

export interface SentimentSplit {
  negative: number;
  neutral: number;
  positive: number;
}

export interface SocialPost {
  comments?: number;
  date: string;
  likes: number;
  message: string;
  shares?: number;
  source: string;
  imageUrl: string;
  commentCount: number;
  likeCount: number;
  shareCount: number;
  username: string;
  verified: boolean;
}

export interface FollowerCount {
  facebook?: number;
  linkedin?: number;
  tiktok?: number;
  instagram?: number;
  twitter?: number;
  youtube?: number;
}

export interface SocialMedia {
  brandSafetyAnalysis?: BrandSafetyAnalysis;
  countFacebookPosts?: number;
  facebookCommentCount?: number;
  facebookFollowerCount?: number;
  facebookLikeCount?: number;
  facebookShareCount?: number;
  famousFollowing?: FamousFollowing[];
  industry?: string;
  maleFemaleSplit?: MaleFemaleSplit;
  sentimentSplit?: SentimentSplit;
  recentPosts?: SocialPost[];
  targetAudience?: string;
  topPost?: SocialPost;
  averageComments?: number;
  averageLikes?: number;
  averageShares?: number;
  totalFollowerCount?: number;
  engagementRate?: number;
  followerCounts?: FollowerCount;
}

export interface LookupData {
  avatarUrl?: string;
  sources?: string[];
  verifiedSources?: string[];
  overviewSummary?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  gender?: string;
  nationality?: string;
  spouse?: string;
  children?: string;
  location?: string;
  company?: string;
  jobTitle?: string;
  birthYear?: number;
  industry?: string;
  emails?: string[];
  phoneNumbers?: string[];
  languages?: Language[];
  socialMediaLinks?: string[];
  similarPeople?: SimilarPerson[];
  sellingSummary?: string;
  personalityInsights?: KeyValue[];
  preferences?: KeyValue[];
  brandPreferences?: BrandPreference[];
  sellingDo?: KeyValue[];
  sellingDont?: KeyValue[];
  careerSummary?: string;
  careerBadges?: string[];
  experiences?: Experience[];
  education?: School[];
  skills?: string[];
  leisureSummary?: string;
  hobbies?: Hobby[];
  eventsSummary?: string;
  events?: EventItem[];
  photos?: Photo[];
  socialSummary?: string;
  adverseMediaResults?: AdverseMediaResult[];
  dataBreaches?: DataBreach[];
  onlinePresence?: OnlinePresence;
  socialMedia?: SocialMedia;
  url?: string;
  slug?: string;
  [key: string]: unknown;
}

export interface LookupResponse {
  lookupId: string;
  candidateId?: string;
  candidate?: LookupCandidate;
  sections: string[];
  status: string;
  stage?: string;
  trial?: boolean;
  preview?: boolean;
  startedAt: string;
  expiresAt?: string;
  finishedAt?: string;
  errorMessage?: string;
  data?: LookupData;
  metadata?: Record<string, string>;
}

export interface LookupDatasource {
  date: string | null;
  lookupId: string;
  source: string;
  data: string;
}

export interface DownloadPdfResponse {
  url: string;
}

export interface HistoryItem {
  date: string;
  fullName: string;
  location: string | null;
  lookupId: string;
  avatarUrl: string;
  candidateId: string | null;
  preview: boolean;
}
