import { Link } from 'react-router-dom'
import { ImageIcon } from 'lucide-react'
import { PRODUCT_BUCKET, publicImageUrl } from '@/lib/storage'
import { formatBdt } from '@/lib/money'

export default function ProductCard({ product }) {
  const image = publicImageUrl(PRODUCT_BUCKET, product.cover_path)

  return (
    <li>
      <Link
        to={`/product/${product.store_slug}/${product.slug}`}
        className="group block overflow-hidden rounded-lg border bg-card shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <div className="relative grid aspect-square place-items-center overflow-hidden bg-muted">
          {image ? (
            <img
              src={image}
              alt=""
              loading="lazy"
              className="size-full object-cover transition-transform group-hover:scale-105"
            />
          ) : (
            <ImageIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          )}
          {product.on_sale && (
            <span className="absolute left-2 top-2 rounded bg-marigold px-2 py-0.5 text-xs font-semibold text-marigold-foreground">
              Sale
            </span>
          )}
        </div>
        <div className="space-y-1 p-3">
          <p className="line-clamp-2 text-sm font-medium">{product.title}</p>
          <p className="text-sm">
            {product.variant_count > 1 && <span className="text-muted-foreground">From </span>}
            <span className="font-semibold">{formatBdt(product.min_price_minor)}</span>
            {product.on_sale && (
              <span className="ml-2 text-muted-foreground line-through">
                {formatBdt(product.compare_at_minor)}
              </span>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">{product.store_name}</p>
        </div>
      </Link>
    </li>
  )
}