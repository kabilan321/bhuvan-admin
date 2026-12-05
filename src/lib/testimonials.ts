/**
 * Testimonials shown in the website's "Stories of Craftsmanship" carousel,
 * managed in the admin (Testimonials). Shared checks for the admin routes.
 */
export type TestimonialInput = {
  name: string
  instagram: string | null
  location: string | null
  product: string | null
  rating: number
  text: string
  photos: { urls: string[] }
  rank: number
  is_published: boolean
}

const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max)

/** Photos must be uploaded files (https URLs), at most 10 */
function photoUrls(value: unknown): string[] | null {
  if (!Array.isArray(value)) return []
  const urls = value.map((u) => text(u, 500)).filter(Boolean)
  if (urls.length > 10 || urls.some((u) => !/^https?:\/\//i.test(u))) return null
  return urls
}

export function parseTestimonial(body: any): { data?: TestimonialInput; error?: string } {
  const name = text(body?.name, 100)
  const quote = text(body?.text, 1000)
  if (name.length < 2) return { error: "Enter the customer's name." }
  if (quote.length < 5) return { error: "Enter what the customer said." }
  const rating = Math.round(Number(body?.rating ?? 5))
  if (!(rating >= 1 && rating <= 5)) return { error: "Rating must be 1 to 5 stars." }
  const urls = photoUrls(body?.photos)
  if (!urls) return { error: "Photos must be uploaded images (up to 10)." }
  const rank = Math.round(Number(body?.rank ?? 0))
  return {
    data: {
      name,
      instagram: text(body?.instagram, 60).replace(/^@+/, "") || null,
      location: text(body?.location, 80) || null,
      product: text(body?.product, 120) || null,
      rating,
      text: quote,
      photos: { urls },
      rank: Number.isFinite(rank) ? rank : 0,
      is_published: body?.is_published !== false,
    },
  }
}

/** Shape sent to the website */
export function toPublic(t: any) {
  return {
    id: t.id,
    name: t.name,
    instagram: t.instagram ?? "",
    location: t.location ?? "",
    product: t.product ?? "",
    rating: t.rating ?? 5,
    text: t.text,
    photos: Array.isArray(t.photos?.urls) ? t.photos.urls : [],
  }
}
