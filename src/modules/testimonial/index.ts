import { Module } from "@medusajs/framework/utils"
import TestimonialModuleService from "./service"

/** Website testimonials (admin → Testimonials). Registered in medusa-config.js. */
export const TESTIMONIAL_MODULE = "testimonial"

export default Module(TESTIMONIAL_MODULE, {
  service: TestimonialModuleService,
})
