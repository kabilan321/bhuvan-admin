import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { TESTIMONIAL_MODULE } from "../../../modules/testimonial"
import type TestimonialModuleService from "../../../modules/testimonial/service"
import { parseTestimonial } from "../../../lib/testimonials"

/** GET /admin/testimonials: all testimonials, in display order (admin → Testimonials) */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve<TestimonialModuleService>(TESTIMONIAL_MODULE)
  const testimonials = await service.listTestimonials({}, { order: { rank: "ASC", created_at: "ASC" }, take: 200 })
  res.json({ testimonials })
}

/** POST /admin/testimonials: add a testimonial */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const { data, error } = parseTestimonial(req.body)
  if (!data) return res.status(400).json({ message: error })
  const service = req.scope.resolve<TestimonialModuleService>(TESTIMONIAL_MODULE)
  const testimonial = await service.createTestimonials(data)
  res.json({ testimonial })
}
