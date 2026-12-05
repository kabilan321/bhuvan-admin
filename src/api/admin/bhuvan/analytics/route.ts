import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { buildAnalytics } from "../../../../lib/analytics"

/** GET /admin/bhuvan/analytics: numbers for the admin "Overview" page (read-only, admins only) */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  res.json(await buildAnalytics(req.scope))
}
