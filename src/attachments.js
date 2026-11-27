export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

export function isPhoto(file) {
  return file.content_type
    ? ['image/jpeg', 'image/png'].includes(file.content_type)
    : /\.(jpe?g|png)$/i.test(file.name)
}
