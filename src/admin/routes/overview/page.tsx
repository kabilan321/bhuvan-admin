import { Button, Container, Heading, StatusBadge, Table, Tabs, Text } from "@medusajs/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { sdk } from "../../lib/sdk"

/**
 * Overview: store analytics in four tabs (Overview, Products, Customers,
 * Customization). Built only from Medusa UI components so it matches the
 * rest of the admin. Data: GET /admin/bhuvan/analytics (src/lib/analytics.ts).
 * The main-menu item (first in the menu) is added in admin-customizations.js.
 */
type Amount = { revenue: number; orders: number }
type OrderStatus = "to_ship" | "shipped" | "delivered" | "cancelled" | "awaiting_payment"
type Count = { label: string; value: number }
type Sales = { label: string; pieces: number; revenue: number }
type Analytics = {
  generated_at: string
  overview: {
    periods: { today: Amount; week: Amount; month: Amount; all: Amount }
    average_order_value: number
    status: Record<OrderStatus, number>
    daily: { date: string; revenue: number; orders: number }[]
    recent_orders: { id: string; display_id: number; created_at: string; customer: string; total: number; status: OrderStatus }[]
  }
  products: {
    best_sellers: { id: string; title: string; pieces: number; revenue: number }[]
    by_category: Sales[]
    by_size: Sales[]
    low_stock: { product_id: string; product: string; size: string; left: number }[]
    low_stock_limit: number
    without_photos: { id: string; title: string; category: string }[]
  }
  customers: {
    total: number
    new_this_month: number
    repeat: number
    top: { name: string; email: string; orders: number; spent: number }[]
    places: Count[]
    newsletter: { total: number; this_month: number }
  }
  customization: null | {
    total: number
    status: { pending: number; accepted: number; cancelled: number }
    garment: Count[]
    material: Count[]
    collar: Count[]
    sleeve: Count[]
    lining: Count[]
    size: Count[]
    latest: { id: string; number: string; name: string; garment: string; material: string; size: string; status: string; created_at: string }[]
  }
}

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n)
const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
const day = (ymd: string) => new Date(`${ymd}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })

const ORDER_STATUS: Record<OrderStatus, { label: string; color: "orange" | "blue" | "green" | "red" | "grey" }> = {
  to_ship: { label: "To ship", color: "orange" },
  shipped: { label: "Shipped", color: "blue" },
  delivered: { label: "Delivered", color: "green" },
  cancelled: { label: "Cancelled", color: "red" },
  awaiting_payment: { label: "Awaiting payment", color: "grey" },
}
const REQUEST_STATUS: Record<string, { label: string; color: "orange" | "green" | "grey" }> = {
  pending: { label: "New", color: "orange" },
  accepted: { label: "Accepted", color: "green" },
  cancelled: { label: "Cancelled", color: "grey" },
}

/** A titled section, like Medusa's own detail-page sections */
const Section = ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
  <Container className="divide-y p-0">
    <div className="px-6 py-4">
      <Heading level="h2">{title}</Heading>
      {subtitle && <Text size="small" className="text-ui-fg-subtle">{subtitle}</Text>}
    </div>
    {children}
  </Container>
)

/** A single number, with an optional line below it */
const Stat = ({ label, value, detail }: { label: string; value: string; detail?: string }) => (
  <Container className="flex flex-col gap-y-1 px-6 py-4">
    <Text size="small" className="text-ui-fg-subtle">{label}</Text>
    <Heading level="h1">{value}</Heading>
    {detail && <Text size="xsmall" className="text-ui-fg-muted">{detail}</Text>}
  </Container>
)

const Empty = ({ text }: { text: string }) => (
  <Text size="small" className="text-ui-fg-subtle px-6 py-4">{text}</Text>
)

/** label / value rows, e.g. Shirt 3, Kurta 1 */
const CountTable = ({ rows, valueLabel = "Requests" }: { rows: Count[]; valueLabel?: string }) =>
  rows.length ? (
    <Table>
      <Table.Header>
        <Table.Row>
          <Table.HeaderCell>Choice</Table.HeaderCell>
          <Table.HeaderCell className="text-right">{valueLabel}</Table.HeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {rows.map((r) => (
          <Table.Row key={r.label}>
            <Table.Cell>{r.label}</Table.Cell>
            <Table.Cell className="text-right">{r.value}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table>
  ) : (
    <Empty text="Nothing yet." />
  )

const SalesTable = ({ rows, labelHeader }: { rows: Sales[]; labelHeader: string }) =>
  rows.length ? (
    <Table>
      <Table.Header>
        <Table.Row>
          <Table.HeaderCell>{labelHeader}</Table.HeaderCell>
          <Table.HeaderCell className="text-right">Pieces sold</Table.HeaderCell>
          <Table.HeaderCell className="text-right">Revenue</Table.HeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {rows.map((r) => (
          <Table.Row key={r.label}>
            <Table.Cell>{r.label}</Table.Cell>
            <Table.Cell className="text-right">{r.pieces}</Table.Cell>
            <Table.Cell className="text-right">{inr(r.revenue)}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table>
  ) : (
    <Empty text="No sales yet." />
  )

const OverviewPage = () => {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["bhuvan-analytics"],
    queryFn: () => sdk.client.fetch<Analytics>("/admin/bhuvan/analytics"),
  })

  if (isLoading) {
    return (
      <Container className="px-6 py-4">
        <Text size="small" className="text-ui-fg-subtle">Loading…</Text>
      </Container>
    )
  }
  if (isError || !data) {
    return (
      <Container className="flex items-center justify-between px-6 py-4">
        <Text size="small">Could not load the numbers.</Text>
        <Button size="small" variant="secondary" onClick={() => refetch()}>Try again</Button>
      </Container>
    )
  }

  const { overview: o, products: p, customers: c, customization: cz } = data
  const daysWithSales = [...o.daily].reverse().filter((d) => d.orders > 0)
  const last30 = o.daily.reduce((s, d) => ({ revenue: s.revenue + d.revenue, orders: s.orders + d.orders }), { revenue: 0, orders: 0 })

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h1">Overview</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Cancelled orders are not counted as sales. Today, this week and this month use India time.
          </Text>
        </div>
        <Button size="small" variant="secondary" isLoading={isFetching} onClick={() => refetch()}>
          Refresh
        </Button>
      </Container>

      <Tabs defaultValue="overview">
        <Tabs.List>
          <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
          <Tabs.Trigger value="products">Products</Tabs.Trigger>
          <Tabs.Trigger value="customers">Customers</Tabs.Trigger>
          <Tabs.Trigger value="customization">Customization</Tabs.Trigger>
        </Tabs.List>

        {/* ---------------- Overview ---------------- */}
        <Tabs.Content value="overview" className="mt-3 flex flex-col gap-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Stat
              label="Revenue this month"
              value={inr(o.periods.month.revenue)}
              detail={`Today ${inr(o.periods.today.revenue)} · This week ${inr(o.periods.week.revenue)} · All time ${inr(o.periods.all.revenue)}`}
            />
            <Stat
              label="Orders this month"
              value={String(o.periods.month.orders)}
              detail={`Today ${o.periods.today.orders} · This week ${o.periods.week.orders} · All time ${o.periods.all.orders}`}
            />
            <Stat label="Average order value" value={inr(o.average_order_value)} detail="All time" />
            <Stat label="Orders to ship" value={String(o.status.to_ship)} detail="Paid, not yet marked shipped" />
          </div>

          <Section title="Order status" subtitle="All orders">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Status</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Orders</Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {(["to_ship", "shipped", "delivered", "cancelled"] as OrderStatus[]).map((s) => (
                  <Table.Row key={s}>
                    <Table.Cell>
                      <StatusBadge color={ORDER_STATUS[s].color}>{ORDER_STATUS[s].label}</StatusBadge>
                    </Table.Cell>
                    <Table.Cell className="text-right">{o.status[s]}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Section>

          <Section
            title="Sales, last 30 days"
            subtitle={`${last30.orders} orders · ${inr(last30.revenue)} · only days with orders are listed`}
          >
            {daysWithSales.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Day</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Orders</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Revenue</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {daysWithSales.map((d) => (
                    <Table.Row key={d.date}>
                      <Table.Cell>{day(d.date)}</Table.Cell>
                      <Table.Cell className="text-right">{d.orders}</Table.Cell>
                      <Table.Cell className="text-right">{inr(d.revenue)}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty text="No orders in the last 30 days." />
            )}
          </Section>

          <Section title="Recent orders" subtitle="Latest 10 · click to open">
            {o.recent_orders.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Order</Table.HeaderCell>
                    <Table.HeaderCell>Date</Table.HeaderCell>
                    <Table.HeaderCell>Customer</Table.HeaderCell>
                    <Table.HeaderCell>Status</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Total</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {o.recent_orders.map((r) => (
                    <Table.Row key={r.id}>
                      <Table.Cell>
                        <Link to={`/orders/${r.id}`} className="text-ui-fg-interactive">#{r.display_id}</Link>
                      </Table.Cell>
                      <Table.Cell>{date(r.created_at)}</Table.Cell>
                      <Table.Cell>{r.customer}</Table.Cell>
                      <Table.Cell>
                        <StatusBadge color={ORDER_STATUS[r.status].color}>{ORDER_STATUS[r.status].label}</StatusBadge>
                      </Table.Cell>
                      <Table.Cell className="text-right">{inr(r.total)}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty text="No orders yet." />
            )}
          </Section>
        </Tabs.Content>

        {/* ---------------- Products ---------------- */}
        <Tabs.Content value="products" className="mt-3 flex flex-col gap-y-3">
          <Section title="Best sellers" subtitle="Top 5 by pieces sold">
            {p.best_sellers.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Product</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Pieces sold</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Revenue</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {p.best_sellers.map((b) => (
                    <Table.Row key={b.id}>
                      <Table.Cell>{b.title}</Table.Cell>
                      <Table.Cell className="text-right">{b.pieces}</Table.Cell>
                      <Table.Cell className="text-right">{inr(b.revenue)}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty text="No sales yet." />
            )}
          </Section>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <Section title="Sales by category">
              <SalesTable rows={p.by_category} labelHeader="Category" />
            </Section>
            <Section title="Sales by size">
              <SalesTable rows={p.by_size} labelHeader="Size" />
            </Section>
          </div>

          <Section
            title="Low stock and sold out"
            subtitle={`Sizes with ${p.low_stock_limit} or fewer left · only products with stock set in Sizes, Price & Stock`}
          >
            {p.low_stock.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Product</Table.HeaderCell>
                    <Table.HeaderCell>Size</Table.HeaderCell>
                    <Table.HeaderCell className="text-right">Left</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {p.low_stock.map((s) => (
                    <Table.Row key={`${s.product_id}-${s.size}`}>
                      <Table.Cell>
                        <Link to={`/products/${s.product_id}`} className="text-ui-fg-interactive">{s.product}</Link>
                      </Table.Cell>
                      <Table.Cell>{s.size}</Table.Cell>
                      <Table.Cell className="text-right">
                        {s.left === 0 ? <StatusBadge color="red">Sold out</StatusBadge> : s.left}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty text="Nothing is running low." />
            )}
          </Section>

          <Section title="Products without photos" subtitle={`${p.without_photos.length} product(s) · click to add photos`}>
            {p.without_photos.length ? (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.HeaderCell>Product</Table.HeaderCell>
                    <Table.HeaderCell>Category</Table.HeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {p.without_photos.map((w) => (
                    <Table.Row key={w.id}>
                      <Table.Cell>
                        <Link to={`/products/${w.id}`} className="text-ui-fg-interactive">{w.title}</Link>
                      </Table.Cell>
                      <Table.Cell>{w.category}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            ) : (
              <Empty text="Every product has a photo." />
            )}
          </Section>
        </Tabs.Content>

        {/* ---------------- Customers ---------------- */}
        <Tabs.Content value="customers" className="mt-3 flex flex-col gap-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Stat label="Customers who ordered" value={String(c.total)} detail={`${c.new_this_month} new this month`} />
            <Stat
              label="Repeat customers"
              value={String(c.repeat)}
              detail={c.total ? `${Math.round((c.repeat / c.total) * 100)}% ordered more than once` : "Ordered more than once"}
            />
            <Stat label="Newsletter subscribers" value={String(c.newsletter.total)} detail={`${c.newsletter.this_month} new this month`} />
            <Stat label="New this month" value={String(c.new_this_month)} detail="First order this month" />
          </div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <Section title="Top customers" subtitle="By total spent">
              {c.top.length ? (
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>Customer</Table.HeaderCell>
                      <Table.HeaderCell className="text-right">Orders</Table.HeaderCell>
                      <Table.HeaderCell className="text-right">Spent</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {c.top.map((t) => (
                      <Table.Row key={t.email}>
                        <Table.Cell>
                          <div className="flex flex-col">
                            <Text size="small" weight="plus">{t.name}</Text>
                            <Text size="xsmall" className="text-ui-fg-subtle">{t.email}</Text>
                          </div>
                        </Table.Cell>
                        <Table.Cell className="text-right">{t.orders}</Table.Cell>
                        <Table.Cell className="text-right">{inr(t.spent)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              ) : (
                <Empty text="No customers yet." />
              )}
            </Section>
            <Section title="Top cities and states" subtitle="Where orders are shipped">
              <CountTable rows={c.places} valueLabel="Orders" />
            </Section>
          </div>
        </Tabs.Content>

        {/* ---------------- Customization ---------------- */}
        <Tabs.Content value="customization" className="mt-3 flex flex-col gap-y-3">
          {!cz ? (
            <Container className="px-6 py-4">
              <Text size="small" className="text-ui-fg-subtle">Customization requests are not available.</Text>
            </Container>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Stat label="All requests" value={String(cz.total)} />
                <Stat label="New" value={String(cz.status.pending)} detail="Waiting for your answer" />
                <Stat label="Accepted" value={String(cz.status.accepted)} />
                <Stat label="Cancelled" value={String(cz.status.cancelled)} />
              </div>

              <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
                <Section title="Shirt or kurta"><CountTable rows={cz.garment} /></Section>
                <Section title="Material"><CountTable rows={cz.material} /></Section>
                <Section title="Size"><CountTable rows={cz.size} /></Section>
                <Section title="Collar"><CountTable rows={cz.collar} /></Section>
                <Section title="Sleeve (shirts)"><CountTable rows={cz.sleeve} /></Section>
                <Section title="Lining (kurtas)"><CountTable rows={cz.lining} /></Section>
              </div>

              <Section title="Latest requests" subtitle="Latest 10 · open Customization requests to answer them">
                {cz.latest.length ? (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Request</Table.HeaderCell>
                        <Table.HeaderCell>Date</Table.HeaderCell>
                        <Table.HeaderCell>Customer</Table.HeaderCell>
                        <Table.HeaderCell>Garment</Table.HeaderCell>
                        <Table.HeaderCell>Material</Table.HeaderCell>
                        <Table.HeaderCell>Size</Table.HeaderCell>
                        <Table.HeaderCell>Status</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {cz.latest.map((r) => (
                        <Table.Row key={r.id}>
                          <Table.Cell>
                            <Link to="/customization-requests" className="text-ui-fg-interactive">{r.number}</Link>
                          </Table.Cell>
                          <Table.Cell>{date(r.created_at)}</Table.Cell>
                          <Table.Cell>{r.name}</Table.Cell>
                          <Table.Cell>{r.garment}</Table.Cell>
                          <Table.Cell>{r.material}</Table.Cell>
                          <Table.Cell>{r.size}</Table.Cell>
                          <Table.Cell>
                            <StatusBadge color={REQUEST_STATUS[r.status]?.color ?? "grey"}>
                              {REQUEST_STATUS[r.status]?.label ?? r.status}
                            </StatusBadge>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                ) : (
                  <Empty text="No requests yet." />
                )}
              </Section>
            </>
          )}
        </Tabs.Content>
      </Tabs>
    </div>
  )
}

// No menu label here: the main-menu item (first in the menu) is added in admin-customizations.js
export default OverviewPage
