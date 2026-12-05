import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { TESTIMONIAL_MODULE } from "../../../modules/testimonial"
import type TestimonialModuleService from "../../../modules/testimonial/service"
import { toPublic } from "../../../lib/testimonials"

/** GET /store/testimonials: published testimonials for the website carousel, in display order */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve<TestimonialModuleService>(TESTIMONIAL_MODULE)
  const testimonials = await service.listTestimonials(
    { is_published: true },
    { order: { rank: "ASC", created_at: "ASC" }, take: 50 }
  )
  res.json({ testimonials: testimonials.map(toPublic) })
}
