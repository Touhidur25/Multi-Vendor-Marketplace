import { supabase } from '@/lib/supabase/client'

export const CATEGORY_BUCKET = 'category-images'
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export function validateImage(file) {
  if (!IMAGE_TYPES[file.type]) return 'Use a JPG, PNG or WebP image.'
  if (file.size > MAX_IMAGE_BYTES) return 'The image must be 2 MB or smaller.'
  return null
}

export function publicImageUrl(bucket, path) {
  if (!path) return null
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

// The file name is generated here. The name the user's file came with is never used.
export async function uploadImage(bucket, folder, file) {
  const problem = validateImage(file)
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