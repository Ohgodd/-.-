export function isPhoto(file) {
  return file.content_type
    ? ['image/jpeg', 'image/png'].includes(file.content_type)
    : /\.(jpe?g|png)$/i.test(file.name)
}
