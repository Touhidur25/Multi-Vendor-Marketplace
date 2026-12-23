import { supabase } from '@/lib/supabase/client'

export const CATEGORY_BUCKET = 'category-images'
export const STORE_BUCKET = 'store-public-assets'
export const PRODUCT_BUCKET = 'product-images'
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
export const MAX_BANNER_BYTES = 3 * 1024 * 1024

export function validateImage(file, maxBytes = MAX_IMAGE_BYTES) {
  if (!IMAGE_TYPES[file.type]) return 'Use a JPG, PNG or WebP image.'
  if (file.size > maxBytes) {
    return `The image must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.`
  }
  return null
}

export function publicImageUrl(bucket, path) {
  if (!path) return null
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

// The file name is generated here. The name the user's file came with is never used.
export async function uploadImage(bucket, folder, file, maxBytes = MAX_IMAGE_BYTES) {
  const problem = validateImage(file, maxBytes)
  if (problem) throw new Error(problem)

  const path = `${folder}/${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type,
    cacheControl: '31536000', // the name is unique, so the file can be cached for a year
  })
  if (error) throw error
  return path
}

// Best effort: a failed clean-up must never break the page
export async function removeImage(bucket, path) {
  if (!path) return
  await supabase.storage.from(bucket).remove([path])
}