import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, RotateCcw, Tag, Truck } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { SITE_NAME } from '@/config/site'
import { CATEGORY_BUCKET, publicImageUrl } from '@/lib/storage'
import { useAuth } from '@/features/auth/useAuth'
import { childrenOf } from '@/features/storefront/categoryTree'
import { fetchListing } from '@/features/storefront/listing'
import ProductGrid, { ProductGridSkeleton } from '@/features/storefront/ProductGrid'
import { useCategories } from '@/features/storefront/useCategories'

// Update this copy as each feature ships (tracking and returns come in later phases).
const TRUST_POINTS = [
  {
    title: 'Reviewed sellers',
    text: 'Every seller applies and is approved by our team before they can list.',
    icon: BadgeCheck,
  },
  { title: 'Order tracking', text: 'Follow each order from confirmation to delivery.', icon: Truck },
  { title: 'Returns and refunds', text: 'Request a return from your order page.', icon: RotateCcw },
]

const BUYER_STEPS = [
  { title: 'Create an account', text: 'Sign up with your email and verify it.' },
  { title: 'Fill one cart', text: 'Add items from as many sellers as you like.' },
  { title: 'Pay once', text: 'One checkout, then follow each seller’s part of your order.' },
]

const SELLER_STEPS = [
  { title: 'Apply', text: 'Share your business details from your account.' },
  { title: 'Get approved', text: 'Our team reviews every application.' },
  { title: 'Start selling', text: 'List products and manage orders from your seller dashboard.' },
]

const SELLER_CTA_CLASS =
  'inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-marigold px-6 text-sm font-medium text-marigold-foreground transition-colors hover:bg-marigold/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

function SellerCta({ user, roles }) {
  if (!user) {
    return <Link to="/signup" className={SELLER_CTA_CLASS}>Create an account to apply</Link>
  }
  if (roles.includes('admin')) {
    return <Link to="/admin" className={SELLER_CTA_CLASS}>Open admin dashboard</Link>
  }
  if (roles.includes('seller')) {
    return <Link to="/seller" className={SELLER_CTA_CLASS}>Go to seller dashboard</Link>
  }
  return <Link to="/become-a-seller" className={SELLER_CTA_CLASS}>Apply to sell</Link>
}

function Steps({ heading, steps }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{heading}</h3>
      <ol className="mt-4 space-y-4">
        {steps.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {i + 1}
            </span>
            <div>
              <p className="font-medium">{step.title}</p>
              <p className="text-sm text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function HomePage() {
  const { user, roles } = useAuth()
  const { categories } = useCategories()
  const topCategories = childrenOf(categories, null).slice(0, 6)

  const { data: arrivals, isLoading: arrivalsLoading } = useQuery({
    queryKey: ['home-new-arrivals'],
    staleTime: 30_000,
    queryFn: () => fetchListing({ sort: 'newest', page: 1 }),
  })

  return (
    <>
      <section className="border-b bg-card bg-[radial-gradient(60%_60%_at_90%_0%,rgba(242,163,58,0.14),transparent)]">
        <div
          className={`mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 lg:py-20 ${
            topCategories.length > 0 ? 'lg:grid-cols-2' : ''
          }`}
        >
          <div>
            <h1 className="max-w-xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
              Shop from many sellers. Check out once.
            </h1>
            <p className="mt-4 max-w-lg text-lg text-muted-foreground">
              Browse independent shops, fill one cart with items from different sellers, and pay in a
              single checkout.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/search" className={buttonVariants({ size: 'lg' })}>
                Browse products
              </Link>
              {!user && (
                <Link to="/signup" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                  Sell on {SITE_NAME}
                </Link>
              )}
            </div>
          </div>

          {topCategories.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-medium text-muted-foreground">Browse by category</h2>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {topCategories.map((c) => {
                  const image = publicImageUrl(CATEGORY_BUCKET, c.image_path)
                  return (
                    <li key={c.id}>
                      <Link
                        to={`/category/${c.slug}`}
                        className="flex h-full flex-col gap-3 rounded-lg border bg-background p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <span className="grid size-10 place-items-center overflow-hidden rounded-md bg-secondary text-primary">
                          {image ? (
                            <img src={image} alt="" className="size-full object-cover" />
                          ) : (
                            <Tag className="size-5" aria-hidden="true" />
                          )}
                        </span>
                        <span className="text-sm font-medium">{c.name}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section aria-label="New arrivals" className="border-b">
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-12">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold tracking-tight">New arrivals</h2>
            <Link to="/search" className="text-sm font-medium text-primary hover:underline">
              View all products
            </Link>
          </div>

          {arrivalsLoading ? (
            <ProductGridSkeleton />
          ) : arrivals?.rows.length ? (
            <ProductGrid products={arrivals.rows} />
          ) : (
            <p className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
              Products will show up here as soon as sellers publish them.
            </p>
          )}
        </div>
      </section>

      <section aria-label="Why shop here" className="border-b bg-card">
        <ul className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-3">
          {TRUST_POINTS.map(({ title, text, icon: Icon }) => (
            <li key={title} className="flex gap-3">
              <Icon className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-b">
        <div className="mx-auto max-w-7xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <Steps heading="For buyers" steps={BUYER_STEPS} />
            <Steps heading="For sellers" steps={SELLER_STEPS} />
          </div>
        </div>
      </section>

      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-12 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight">Have something to sell?</h2>
            <p className="mt-2 text-primary-foreground/80">
              Apply with your business details. Once our team approves you, you can list products and
              manage orders from your seller dashboard.
            </p>
          </div>
          <SellerCta user={user} roles={roles} />
        </div>
      </section>
    </>
  )
}