import { ApiError } from "@/lib/api";

export const termsNotPublished = () => new ApiError(404, "terms_not_published", "Todavía no hay términos publicados.");
