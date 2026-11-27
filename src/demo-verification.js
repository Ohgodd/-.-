export const DEMO_CODE = '123456'

export function contactTarget(form, channel) {
  const value = form[channel] || ''
  return channel === 'email'
    ? value.trim().toLowerCase()
    : value.replace(/\D/g, '')
}

export function demoContactVerified(form, channel) {
  const target = contactTarget(form, channel)
  return Boolean(
    target &&
    form.demoVerification?.[channel] === target &&
    form[`${channel}Code`] === DEMO_CODE,
  )
}

export function demoContactsVerified(form) {
  return ['email', 'phone'].every((channel) =>
    demoContactVerified(form, channel),
  )
}
