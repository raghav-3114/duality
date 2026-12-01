export async function api(path, options = {}) {
  const { body, headers, ...request } = options
  let response
  try {
    response = await fetch(`/api${path}`, {
      ...request,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('The connection dropped. Check your internet connection and try again.', { cause: error })
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload) {
    const error = new Error(
      payload?.error?.message || 'The server is temporarily unavailable. Please try again.',
    )
    error.code = payload?.error?.code
    error.details = payload?.error?.details
    error.status = response.status
    throw error
  }
  return payload.data
}

export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text)
  const field = document.createElement('textarea')
  field.value = text
  field.style.cssText = 'position:fixed;left:-9999px'
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  if (!copied) throw new Error('Copy failed. Select and copy the text manually.')
}
