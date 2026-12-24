create extension if not exists pg_trgm with schema extensions;

create index products_title_trgm_idx
  on public.products using gin (title extensions.gin_trgm_ops);
create index products_description_trgm_idx
  on public.products using gin (description extensions.gin_trgm_ops);
create index products_published_category_idx
  on public.products (category_id) where status = 'published';

create view public.storefront_products
with (security_invoker = true) as
select
  p.id,
  p.slug,
  p.title,
  p.description,
  p.category_id,
  p.brand_id,
  p.store_id,
  p.published_at,
  s.slug as store_slug,
  s.name as store_name,
  cheapest.effective_minor as min_price_minor,
  cheapest.price_minor as compare_at_minor,
  (cheapest.sale_price_minor is not null) as on_sale,
  (
    select count(*) from public.product_variants v
    where v.product_id = p.id and v.is_active
  ) as variant_count,
  cover.path as cover_path
from public.products p
join public.stores s on s.id = p.store_id and s.status = 'active'
-- inner join: a product with no active variant can't be bought, so it isn't listed
join lateral (
  select
    v.price_minor,
    v.sale_price_minor,
    coalesce(v.sale_price_minor, v.price_minor) as effective_minor
  from public.product_variants v
  where v.product_id = p.id and v.is_active
  order by coalesce(v.sale_price_minor, v.price_minor), v.sort_order
  limit 1
) cheapest on true
left join lateral (
  select i.path
  from public.product_images i
  where i.product_id = p.id
  order by i.sort_order, i.created_at
  limit 1
) cover on true
where p.status = 'published';

revoke all on public.storefront_products from anon, authenticated;
grant select on public.storefront_products to anon, authenticated;