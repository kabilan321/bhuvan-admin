import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

/**
 * Numbers for the admin "Overview" page (src/admin/routes/overview).
 * Read-only. Cancelled and draft orders never count as sales.
 * Periods (today / this week / this month) use India time; weeks start Monday.
 */

const IST_MS = 330 * 60 * 1000
const LOW_STOCK = 2
const PAID = new Set(["completed", "captured", "authorized", "partially_captured", "partially_authorized"])

/** "YYYY-MM-DD" of a moment, in India time */
const istDay = (d: string | Date) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10)
const money = (n: unknown) => Math.round(Number(n ?? 0) * 100) / 100
const sizeLabel = (v: string | null | undefined) => (!v || /^default/i.test(v) ? "One size" : v)

type Status = "to_ship" | "shipped" | "delivered" | "cancelled" | "awaiting_payment"

function orderStatus(o: any): Status {
  if (o.status === "canceled" || o.canceled_at) return "cancelled"
  const live = (o.fulfillments ?? []).filter((f: any) => f && !f.canceled_at)
  if (live.some((f: any) => f.delivered_at)) return "delivered"
  if (live.some((f: any) => f.shipped_at)) return "shipped"
  const paid = (o.payment_collections ?? []).some((p: any) => PAID.has(p?.status))
  return paid ? "to_ship" : "awaiting_payment"
}

function topBy<T>(map: Map<string, T>, score: (v: T) => number, n: number) {
  return [...map.entries()].sort((a, b) => score(b[1]) - score(a[1])).slice(0, n)
}

export async function buildAnalytics(container: MedusaContainer) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const now = new Date()
  const today = istDay(now)
  const month = today.slice(0, 7)
  const nowIst = new Date(now.getTime() + IST_MS)
  const weekStart = istDay(new Date(now.getTime() - ((nowIst.getUTCDay() + 6) % 7) * 86400000))

  // ---- Orders ----------------------------------------------------------
  const { data: rawOrders } = await query.graph({
    entity: "order",
    fields: [
      "id", "display_id", "created_at", "status", "canceled_at", "is_draft_order", "email", "total",
      "fulfillments.shipped_at", "fulfillments.delivered_at", "fulfillments.canceled_at",
      "payment_collections.status",
      "items.quantity", "items.product_id", "items.product_title", "items.variant_title", "items.total",
      "shipping_address.first_name", "shipping_address.last_name", "shipping_address.city", "shipping_address.province",
    ],
  })
  const orders = (rawOrders as any[])
    .filter((o) => !o.is_draft_order)
    .map((o) => ({ ...o, _status: orderStatus(o), _day: istDay(o.created_at), _total: money(o.total) }))
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
  const sales = orders.filter((o) => o._status !== "cancelled")

  const period = (from: string | null) => {
    const list = from ? sales.filter((o) => o._day >= from) : sales
    return { revenue: money(list.reduce((s, o) => s + o._total, 0)), orders: list.length }
  }
  const periods = { today: period(today), week: period(weekStart), month: period(`${month}-01`), all: period(null) }

  const statusCounts: Record<Status, number> = { to_ship: 0, shipped: 0, delivered: 0, cancelled: 0, awaiting_payment: 0 }
  orders.forEach((o) => statusCounts[o._status as Status]++)

  // Last 30 days, India time
  const daily: { date: string; revenue: number; orders: number }[] = []
  for (let i = 29; i >= 0; i--) {
    const date = istDay(new Date(now.getTime() - i * 86400000))
    const list = sales.filter((o) => o._day === date)
    daily.push({ date, revenue: money(list.reduce((s, o) => s + o._total, 0)), orders: list.length })
  }

  const customerName = (o: any) =>
    [o.shipping_address?.first_name, o.shipping_address?.last_name].filter(Boolean).join(" ") || o.email || "Customer"
  const recentOrders = orders.slice(0, 10).map((o) => ({
    id: o.id,
    display_id: o.display_id,
    created_at: o.created_at,
    customer: customerName(o),
    total: o._total,
    status: o._status,
  }))

  // ---- Products ----------------------------------------------------------
  const items = sales.flatMap((o) => (o.items ?? []).filter(Boolean))
  const productIds = [...new Set(items.map((i: any) => i.product_id).filter(Boolean))]
  const { data: soldProducts } = productIds.length
    ? await query.graph({
        entity: "product",
        fields: ["id", "categories.name"],
        filters: { id: productIds },
        withDeleted: true,
      } as any)
    : { data: [] as any[] }
  const categoryOf = new Map((soldProducts as any[]).map((p) => [p.id, p.categories?.[0]?.name ?? "No category"]))

  const byProduct = new Map<string, { title: string; pieces: number; revenue: number }>()
  const byCategory = new Map<string, { pieces: number; revenue: number }>()
  const bySize = new Map<string, { pieces: number; revenue: number }>()
  for (const i of items as any[]) {
    const pieces = Number(i.quantity ?? 0)
    const revenue = money(i.total)
    const key = i.product_id ?? i.product_title
    const p = byProduct.get(key) ?? { title: i.product_title ?? "Product", pieces: 0, revenue: 0 }
    p.pieces += pieces
    p.revenue = money(p.revenue + revenue)
    byProduct.set(key, p)
    const cat = categoryOf.get(i.product_id) ?? "No category"
    const c = byCategory.get(cat) ?? { pieces: 0, revenue: 0 }
    c.pieces += pieces
    c.revenue = money(c.revenue + revenue)
    byCategory.set(cat, c)
    const size = sizeLabel(i.variant_title)
    const s = bySize.get(size) ?? { pieces: 0, revenue: 0 }
    s.pieces += pieces
    s.revenue = money(s.revenue + revenue)
    bySize.set(size, s)
  }

  const { data: allProducts } = await query.graph({
    entity: "product",
    fields: ["id", "title", "status", "thumbnail", "images.id", "categories.name"],
  })
  const withoutPhotos = (allProducts as any[])
    .filter((p) => !p.thumbnail && !(p.images ?? []).length)
    .map((p) => ({ id: p.id, title: p.title, category: p.categories?.[0]?.name ?? "No category" }))
  // Categories with no sales yet still show, at zero
  for (const p of allProducts as any[]) {
    const cat = p.categories?.[0]?.name
    if (cat && !byCategory.has(cat)) byCategory.set(cat, { pieces: 0, revenue: 0 })
  }

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: [
      "id", "title", "manage_inventory", "product.id", "product.title",
      "inventory_items.inventory.location_levels.stocked_quantity",
      "inventory_items.inventory.location_levels.reserved_quantity",
    ],
    filters: { manage_inventory: true },
  })
  const lowStock = (variants as any[])
    .map((v) => {
      const levels = v.inventory_items?.[0]?.inventory?.location_levels ?? []
      const left = levels.reduce(
        (s: number, l: any) => s + Math.max(0, Number(l?.stocked_quantity ?? 0) - Number(l?.reserved_quantity ?? 0)),
        0
      )
      return { product_id: v.product?.id, product: v.product?.title ?? "Product", size: sizeLabel(v.title), left }
    })
    .filter((v) => v.left <= LOW_STOCK)
    .sort((a, b) => a.left - b.left || a.product.localeCompare(b.product))

  // ---- Customers ----------------------------------------------------------
  const byEmail = new Map<string, { name: string; email: string; orders: number; spent: number; first: string }>()
  for (const o of [...sales].reverse()) {
    const email = (o.email ?? "").toLowerCase()
    if (!email) continue
    const c = byEmail.get(email) ?? { name: customerName(o), email, orders: 0, spent: 0, first: o._day }
    c.orders++
    c.spent = money(c.spent + o._total)
    byEmail.set(email, c)
  }
  const customersList = [...byEmail.values()]
  const places = new Map<string, number>()
  for (const o of sales) {
    const place = [o.shipping_address?.city, o.shipping_address?.province].filter(Boolean).join(", ")
    if (place) places.set(place, (places.get(place) ?? 0) + 1)
  }

  const { data: subscribers } = await query.graph({
    entity: "customer",
    fields: ["id", "metadata"],
  })
  const newsletter = (subscribers as any[]).filter((c) => c.metadata?.newsletter)
  const newsletterThisMonth = newsletter.filter(
    (c) => c.metadata?.newsletter_subscribed_at && istDay(c.metadata.newsletter_subscribed_at) >= `${month}-01`
  ).length

  // ---- Customization requests ----------------------------------------------
  let customization: any = null
  try {
    const service: any = container.resolve("customization")
    const requests: any[] = await service.listCustomizationRequests({}, { order: { created_at: "DESC" }, take: 1000 })
    const count = (pick: (r: any) => string | null | undefined) => {
      const m = new Map<string, number>()
      requests.forEach((r) => {
        const k = pick(r)
        if (k) m.set(k, (m.get(k) ?? 0) + 1)
      })
      return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value }))
    }
    customization = {
      total: requests.length,
      status: {
        pending: requests.filter((r) => r.status === "pending").length,
        accepted: requests.filter((r) => r.status === "accepted").length,
        cancelled: requests.filter((r) => r.status === "cancelled").length,
      },
      garment: count((r) => (r.garment === "kurta" ? "Kurta" : "Shirt")),
      material: count((r) => (r.material === "Other material" && r.material_other ? `Other: ${r.material_other}` : r.material)),
      collar: count((r) => r.collar),
      sleeve: count((r) => r.sleeve),
      lining: count((r) => r.lining),
      size: count((r) => r.size),
      latest: requests.slice(0, 10).map((r) => ({
        id: r.id,
        number: `BR-${String(r.id).slice(-6).toUpperCase()}`,
        name: r.name,
        garment: r.garment === "kurta" ? "Kurta" : "Shirt",
        material: r.material === "Other material" && r.material_other ? r.material_other : r.material,
        size: r.size,
        status: r.status,
        created_at: r.created_at,
      })),
    }
  } catch {
    customization = null
  }

  return {
    generated_at: now.toISOString(),
    overview: {
      periods,
      average_order_value: periods.all.orders ? money(periods.all.revenue / periods.all.orders) : 0,
      status: statusCounts,
      daily,
      recent_orders: recentOrders,
    },
    products: {
      best_sellers: topBy(byProduct, (v) => v.pieces * 1e9 + v.revenue, 5).map(([id, v]) => ({ id, ...v })),
      by_category: topBy(byCategory, (v) => v.revenue * 1e6 + v.pieces, 20).map(([label, v]) => ({ label, ...v })),
      by_size: topBy(bySize, (v) => v.pieces, 20).map(([label, v]) => ({ label, ...v })),
      low_stock: lowStock,
      low_stock_limit: LOW_STOCK,
      without_photos: withoutPhotos,
    },
    customers: {
      total: customersList.length,
      new_this_month: customersList.filter((c) => c.first >= `${month}-01`).length,
      repeat: customersList.filter((c) => c.orders > 1).length,
      top: [...customersList].sort((a, b) => b.spent - a.spent).slice(0, 5),
      places: topBy(places, (v) => v, 5).map(([label, value]) => ({ label, value })),
      newsletter: { total: newsletter.length, this_month: newsletterThisMonth },
    },
    customization,
  }
}
