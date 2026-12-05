import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { TESTIMONIAL_MODULE } from "../../../../modules/testimonial"
import type TestimonialModuleService from "../../../../modules/testimonial/service"
import { parseTestimonial } from "../../../../lib/testimonials"

/** POST /admin/testimonials/:id: save changes to a testimonial */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const { data, error } = parseTestimonial(req.body)
  if (!data) return res.status(400).json({ message: error })
  const service = req.scope.resolve<TestimonialModuleService>(TESTIMONIAL_MODULE)
  await service.retrieveTestimonial(req.params.id) // 404 if missing
  const testimonial = await service.updateTestimonials({ id: req.params.id, ...data })
  res.json({ testimonial })
}

/** DELETE /admin/testimonials/:id */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve<TestimonialModuleService>(TESTIMONIAL_MODULE)
  await service.retrieveTestimonial(req.params.id)
  await service.deleteTestimonials(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
