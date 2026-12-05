import { model } from "@medusajs/framework/utils"

/**
 * A customer story for the website's "Stories of Craftsmanship" carousel.
 * Managed in the admin under Testimonials; the website shows the published
 * ones, lowest display order first.
 */
const Testimonial = model.define("testimonial", {
  id: model.id({ prefix: "testi" }).primaryKey(),
  name: model.text(),
  instagram: model.text().nullable(), // username without "@"
  location: model.text().nullable(),
  product: model.text().nullable(),
  rating: model.number().default(5), // 1–5 stars
  text: model.text(),
  photos: model.json().default({ urls: [] } as any), // { urls: string[] }, uploaded to Cloudflare R2
  rank: model.number().default(0), // display order, lowest first
  is_published: model.boolean().default(true),
})

export default Testimonial
