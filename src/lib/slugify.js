// "Mobile Phones" becomes "mobile-phones". Bangla names give an empty result, so type the slug yourself.
export function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}