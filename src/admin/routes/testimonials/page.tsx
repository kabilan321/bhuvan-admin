import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  IconButton,
  Input,
  Label,
  Switch,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { ArrowLeft, ArrowRight, Plus, Trash } from "@medusajs/icons"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { sdk } from "../../lib/sdk"

/**
 * Testimonials: the customer stories in the website's "Stories of
 * Craftsmanship" carousel. Add, edit, hide or delete them here; photos are
 * uploaded to the store's file storage (Cloudflare R2).
 *
 * Backend: src/api/admin/testimonials, data in src/modules/testimonial.
 * The main-menu item is added in admin-customizations.js.
 */
type Testimonial = {
  id: string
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
type Form = {
  id?: string
  name: string
  instagram: string
  location: string
  product: string
  rating: number
  text: string
  photos: string[]
  rank: string
  is_published: boolean
}

const EMPTY: Form = {
  name: "",
  instagram: "",
  location: "",
  product: "",
  rating: 5,
  text: "",
  photos: [],
  rank: "0",
  is_published: true,
}
const toForm = (t: Testimonial): Form => ({
  id: t.id,
  name: t.name,
  instagram: t.instagram ?? "",
  location: t.location ?? "",
  product: t.product ?? "",
  rating: t.rating,
  text: t.text,
  photos: t.photos?.urls ?? [],
  rank: String(t.rank ?? 0),
  is_published: t.is_published,
})
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n)

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-y-2">
    <Label size="small" weight="plus">{label}</Label>
    {children}
  </div>
)

const TestimonialsPage = () => {
  const queryClient = useQueryClient()
  const queryKey = ["bhuvan-testimonials"]
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => sdk.client.fetch<{ testimonials: Testimonial[] }>("/admin/testimonials"),
  })
  const list = data?.testimonials ?? []

  const [form, setForm] = useState<Form | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => (f ? { ...f, [key]: value } : f))
  const refresh = () => queryClient.invalidateQueries({ queryKey })

  const openNew = () =>
    setForm({ ...EMPTY, rank: String(list.length ? Math.max(...list.map((t) => t.rank)) + 1 : 0) })

  const uploadPhotos = async (files: FileList | null) => {
    if (!files?.length || !form) return
    const chosen = Array.from(files).filter((f) => f.type.startsWith("image/"))
    if (form.photos.length + chosen.length > 10) {
      toast.error("Up to 10 photos per testimonial")
      return
    }
    setUploading(true)
    try {
      const { files: uploaded } = await sdk.admin.upload.create({ files: chosen })
      setForm((f) => (f ? { ...f, photos: [...f.photos, ...uploaded.map((u) => u.url)] } : f))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not upload the photos")
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  const movePhoto = (i: number, by: number) =>
    setForm((f) => {
      if (!f) return f
      const photos = [...f.photos]
      const j = i + by
      if (j < 0 || j >= photos.length) return f
      ;[photos[i], photos[j]] = [photos[j], photos[i]]
      return { ...f, photos }
    })

  const save = async () => {
    if (!form) return
    if (form.name.trim().length < 2) return toast.error("Enter the customer's name")
    if (form.text.trim().length < 5) return toast.error("Enter what the customer said")
    setSaving(true)
    try {
      const body = {
        name: form.name,
        instagram: form.instagram,
        location: form.location,
        product: form.product,
        rating: form.rating,
        text: form.text,
        photos: form.photos,
        rank: Number(form.rank) || 0,
        is_published: form.is_published,
      }
      await sdk.client.fetch(form.id ? `/admin/testimonials/${form.id}` : "/admin/testimonials", {
        method: "POST",
        body,
      })
      await refresh()
      toast.success(form.id ? "Testimonial saved" : "Testimonial added")
      setForm(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the testimonial")
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!form?.id || !window.confirm(`Delete the testimonial from ${form.name}?`)) return
    setSaving(true)
    try {
      await sdk.client.fetch(`/admin/testimonials/${form.id}`, { method: "DELETE" })
      await refresh()
      toast.success("Testimonial deleted")
      setForm(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the testimonial")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h1">Testimonials</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Customer stories in the website's "Stories of Craftsmanship" section, shown in this order.
          </Text>
        </div>
        <Button size="small" onClick={openNew}>
          <Plus />
          Add testimonial
        </Button>
      </div>

      <div className="text-ui-fg-subtle hidden grid-cols-[64px_1.5fr_1.2fr_0.8fr_0.5fr_0.7fr] gap-3 px-6 py-3 md:grid">
        {["Photo", "Customer", "Product", "Rating", "Order", "Status"].map((h) => (
          <Text key={h} size="small" weight="plus">{h}</Text>
        ))}
      </div>

      {isLoading ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-6">Loading…</Text>
      ) : !list.length ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-6">No testimonials yet. Click "Add testimonial".</Text>
      ) : (
        list.map((t) => (
          <button
            key={t.id}
            onClick={() => setForm(toForm(t))}
            className="hover:bg-ui-bg-base-hover grid w-full grid-cols-[64px_1fr] items-center gap-3 px-6 py-3 text-left md:grid-cols-[64px_1.5fr_1.2fr_0.8fr_0.5fr_0.7fr]"
          >
            <div className="bg-ui-bg-subtle h-14 w-12 overflow-hidden rounded-md border">
              {t.photos?.urls?.[0] && <img src={t.photos.urls[0]} alt="" className="h-full w-full object-cover" />}
            </div>
            <div>
              <Text size="small" weight="plus">{t.name}</Text>
              {t.instagram && <Text size="xsmall" className="text-ui-fg-subtle">@{t.instagram}</Text>}
            </div>
            <Text size="small" className="hidden md:block">{t.product || "—"}</Text>
            <Text size="small" className="hidden md:block">{stars(t.rating)}</Text>
            <Text size="small" className="hidden md:block">{t.rank}</Text>
            <div className="hidden md:block">
              <Badge size="2xsmall" color={t.is_published ? "green" : "grey"}>
                {t.is_published ? "Shown" : "Hidden"}
              </Badge>
            </div>
          </button>
        ))
      )}

      <Drawer open={!!form} onOpenChange={(open) => !open && setForm(null)}>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>{form?.id ? "Edit testimonial" : "Add testimonial"}</Drawer.Title>
          </Drawer.Header>
          {form && (
            <Drawer.Body className="flex flex-col gap-y-5 overflow-y-auto">
              <Field label="Customer name">
                <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Karthik Raman" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Instagram (without @)">
                  <Input value={form.instagram} onChange={(e) => set("instagram", e.target.value)} placeholder="karthik.raman" />
                </Field>
                <Field label="City">
                  <Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Chennai" />
                </Field>
              </div>
              <Field label="Product">
                <Input value={form.product} onChange={(e) => set("product", e.target.value)} placeholder="e.g. Kolam Silk Shirt & Veshti" />
              </Field>
              <Field label="What they said">
                <Textarea rows={4} value={form.text} onChange={(e) => set("text", e.target.value)} />
              </Field>
              <Field label="Rating">
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => set("rating", n)}
                      className={`text-2xl leading-none ${n <= form.rating ? "text-ui-fg-base" : "text-ui-fg-muted"}`}
                      aria-label={`${n} star${n > 1 ? "s" : ""}`}
                    >
                      ★
                    </button>
                  ))}
                </div>
              </Field>

              <Field label={`Photos (${form.photos.length}/10) — the first one is shown first`}>
                <div className="flex flex-wrap gap-3">
                  {form.photos.map((url, i) => (
                    <div key={url} className="flex flex-col items-center gap-1">
                      <div className="h-24 w-20 overflow-hidden rounded-md border">
                        <img src={url} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="flex">
                        <IconButton size="2xsmall" variant="transparent" aria-label="Move left" disabled={i === 0} onClick={() => movePhoto(i, -1)}>
                          <ArrowLeft />
                        </IconButton>
                        <IconButton
                          size="2xsmall"
                          variant="transparent"
                          aria-label="Remove photo"
                          onClick={() => set("photos", form.photos.filter((_, k) => k !== i))}
                        >
                          <Trash />
                        </IconButton>
                        <IconButton size="2xsmall" variant="transparent" aria-label="Move right" disabled={i === form.photos.length - 1} onClick={() => movePhoto(i, 1)}>
                          <ArrowRight />
                        </IconButton>
                      </div>
                    </div>
                  ))}
                </div>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => uploadPhotos(e.target.files)}
                />
                <div>
                  <Button size="small" variant="secondary" isLoading={uploading} onClick={() => fileInput.current?.click()}>
                    <Plus />
                    Upload photos
                  </Button>
                </div>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Display order (lowest first)">
                  <Input type="number" value={form.rank} onChange={(e) => set("rank", e.target.value)} />
                </Field>
                <Field label="Show on website">
                  <div className="flex h-8 items-center gap-2">
                    <Switch checked={form.is_published} onCheckedChange={(v) => set("is_published", v)} />
                    <Text size="small">{form.is_published ? "Shown" : "Hidden"}</Text>
                  </div>
                </Field>
              </div>
            </Drawer.Body>
          )}
          <Drawer.Footer>
            {form?.id && (
              <Button size="small" variant="danger" disabled={saving} onClick={remove}>
                Delete
              </Button>
            )}
            <Drawer.Close asChild>
              <Button size="small" variant="secondary" disabled={saving}>
                Cancel
              </Button>
            </Drawer.Close>
            <Button size="small" isLoading={saving} disabled={uploading} onClick={save}>
              Save
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

// No menu label here: the main-menu item is added in admin-customizations.js
export default TestimonialsPage
