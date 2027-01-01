import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from "@/services/apiClient";

export type ReviewPhoto = { id?: string; url: string; thumbnailUrl?: string | null };
export type ReviewVendorResponse = { message?: string; text?: string; createdAt?: string | null };
export type CustomerReview = {
  id: string;
  productId?: string | null;
  productName?: string | null;
  productImageUrl?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  orderId?: string | null;
  service?: string | null;
  rating: number;
  title?: string | null;
  body?: string | null;
  comment?: string | null;
  tags?: string[];
  status?: string | null;
  verifiedPurchase?: boolean;
  photos?: ReviewPhoto[];
  helpfulCount?: number;
  reported?: boolean;
  vendorResponse?: ReviewVendorResponse | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type RatingDistribution = Record<string, number>;
export type ReviewSummary = {
  averageRating: number;
  approvedReviewCount: number;
  distribution?: RatingDistribution;
};
export type ReviewPage = {
  reviews: CustomerReview[];
  summary?: ReviewSummary;
  nextCursor?: string | null;
  hasMore?: boolean;
};

export type CreateReviewInput = {
  orderId?: string;
  deliveryId?: string;
  productId?: string;
  vendorId?: string;
  service?: string;
  rating: number;
  title?: string;
  body?: string;
  comment?: string;
  tags?: string[];
  photoIds?: string[];
};

type ReviewQuery = { cursor?: string; limit?: number; sort?: "newest" | "highest" | "lowest" | "photos"; rating?: number };

const PRODUCT_TTL = 45_000;
const VENDOR_TTL = 45_000;
const productCache = new Map<string, { expiresAt: number; page: ReviewPage }>();
const vendorCache = new Map<string, { expiresAt: number; page: ReviewPage }>();
const productRequests = new Map<string, Promise<ReviewPage>>();
const vendorRequests = new Map<string, Promise<ReviewPage>>();

function queryString(query: ReviewQuery = {}) {
  return Object.entries(query).filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`).join("&");
}

function normalizeReview(value: unknown): CustomerReview {
  const row = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return {
    id: String(row.id ?? row._id ?? ""),
    productId: row.productId == null ? null : String(row.productId),
    productName: row.productName == null ? null : String(row.productName),
    productImageUrl: row.productImageUrl == null ? null : String(row.productImageUrl),
    vendorId: row.vendorId == null ? null : String(row.vendorId),
    vendorName: row.vendorName == null ? null : String(row.vendorName),
    orderId: row.orderId == null ? null : String(row.orderId),
    service: row.service == null ? null : String(row.service),
    rating: Math.max(0, Math.min(5, Number(row.rating ?? row.stars ?? 0))),
    title: row.title == null ? null : String(row.title),
    body: row.body == null ? (row.comment == null ? null : String(row.comment)) : String(row.body),
    comment: row.comment == null ? null : String(row.comment),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    status: row.status == null ? null : String(row.status),
    verifiedPurchase: Boolean(row.verifiedPurchase ?? row.isVerifiedPurchase ?? row.verified),
    photos: Array.isArray(row.photos) ? row.photos.map((photo) => {
      const item = (photo && typeof photo === "object" ? photo : {}) as Record<string, unknown>;
      return { id: item.id == null ? undefined : String(item.id), url: String(item.url ?? item.imageUrl ?? ""), thumbnailUrl: item.thumbnailUrl == null ? null : String(item.thumbnailUrl) };
    }).filter((photo) => photo.url) : [],
    helpfulCount: Number(row.helpfulCount ?? row.helpfulVotes ?? 0),
    reported: Boolean(row.reported),
    vendorResponse: row.vendorResponse && typeof row.vendorResponse === "object" ? row.vendorResponse as ReviewVendorResponse : null,
    createdAt: row.createdAt == null ? null : String(row.createdAt),
    updatedAt: row.updatedAt == null ? null : String(row.updatedAt),
  };
}

function normalizePage(value: unknown): ReviewPage {
  const data = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const rows = Array.isArray(data.reviews) ? data.reviews : Array.isArray(data.items) ? data.items : [];
  const summaryValue = (data.summary ?? data.ratingSummary) as Record<string, unknown> | undefined;
  return {
    reviews: rows.map(normalizeReview).filter((review) => review.id),
    summary: summaryValue ? {
      averageRating: Number(summaryValue.averageRating ?? summaryValue.average ?? 0),
      approvedReviewCount: Number(summaryValue.approvedReviewCount ?? summaryValue.reviewCount ?? summaryValue.count ?? 0),
      distribution: summaryValue.distribution && typeof summaryValue.distribution === "object" ? summaryValue.distribution as RatingDistribution : undefined,
    } : undefined,
    nextCursor: data.nextCursor == null ? null : String(data.nextCursor),
    hasMore: Boolean(data.hasMore ?? data.nextCursor),
  };
}

async function getPage(path: string, query: ReviewQuery, cache: Map<string, { expiresAt: number; page: ReviewPage }>, requests: Map<string, Promise<ReviewPage>>, ttl: number) {
  const key = `${path}?${queryString(query)}`;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.page;
  const existing = requests.get(key);
  if (existing) return existing;
  const request = apiGet<unknown>(`${path}${queryString(query) ? `?${queryString(query)}` : ""}`)
    .then(normalizePage)
    .then((page) => { cache.set(key, { expiresAt: Date.now() + ttl, page }); return page; })
    .finally(() => requests.delete(key));
  requests.set(key, request);
  return request;
}

export function getProductReviews(productId: string, query: ReviewQuery = {}) {
  return getPage(`/api/v1/customer/reviews/product/${encodeURIComponent(productId)}`, query, productCache, productRequests, PRODUCT_TTL);
}

export function getVendorReviews(vendorId: string, query: ReviewQuery = {}) {
  return getPage(`/api/v1/customer/reviews/vendor/${encodeURIComponent(vendorId)}`, query, vendorCache, vendorRequests, VENDOR_TTL);
}

export async function getMyReviews(query: ReviewQuery = {}): Promise<ReviewPage> {
  return normalizePage(await apiGet<unknown>(`/api/v1/customer/reviews/mine${queryString(query) ? `?${queryString(query)}` : ""}`));
}

export async function createCustomerReview(input: CreateReviewInput) {
  const data = await apiPost<{ review?: CustomerReview } | CustomerReview>("/api/v1/customer/reviews", input);
  const review = (data as { review?: CustomerReview }).review ?? data as CustomerReview;
  invalidateReviewCache(input.productId, input.vendorId);
  return normalizeReview(review);
}

export async function uploadReviewPhoto(uri: string, fileName = "review-photo.jpg", mimeType = "image/jpeg") {
  const form = new FormData();
  form.append("photo", { uri, name: fileName, type: mimeType } as unknown as Blob);
  const data = await apiUpload<{ photo?: ReviewPhoto } | ReviewPhoto>("/api/v1/customer/reviews/photo", form);
  return (data as { photo?: ReviewPhoto }).photo ?? data as ReviewPhoto;
}

export async function updateCustomerReview(id: string, input: Partial<CreateReviewInput>) {
  const data = await apiPatch<{ review?: CustomerReview } | CustomerReview>(`/api/v1/customer/reviews/${encodeURIComponent(id)}`, input);
  invalidateReviewCache(input.productId, input.vendorId);
  return normalizeReview((data as { review?: CustomerReview }).review ?? data as CustomerReview);
}

export async function deleteCustomerReview(id: string) {
  await apiDelete(`/api/v1/customer/reviews/${encodeURIComponent(id)}`);
  invalidateReviewCache();
}

export async function voteReviewHelpful(id: string) {
  const data = await apiPost<{ review?: CustomerReview } | CustomerReview>(`/api/v1/customer/reviews/${encodeURIComponent(id)}/helpful`, {});
  invalidateReviewCache();
  return normalizeReview((data as { review?: CustomerReview }).review ?? data as CustomerReview);
}

export function reportCustomerReview(id: string, reason?: string) {
  return apiPost(`/api/v1/customer/reviews/${encodeURIComponent(id)}/report`, { reason: reason?.trim() || "Inappropriate content" });
}

export function invalidateReviewCache(productId?: string, vendorId?: string) {
  if (productId) for (const key of productCache.keys()) if (key.includes(`/product/${encodeURIComponent(productId)}`)) productCache.delete(key);
  else productCache.clear();
  if (vendorId) for (const key of vendorCache.keys()) if (key.includes(`/vendor/${encodeURIComponent(vendorId)}`)) vendorCache.delete(key);
  else vendorCache.clear();
}
