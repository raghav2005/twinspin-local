// Only an explicitly selected, owner-controlled Apple playlist cover may be sent.
export async function jpegCover(template: string) {
  const url = new URL(template.replace('{w}', '400').replace('{h}', '400').replace('{f}', 'jpg'))
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.mzstatic.com') ||
    url.port ||
    url.username ||
    url.password
  )
    throw Error('Unsupported artwork host.')
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('image/jpeg'))
    throw Error('Expected a JPEG cover.')
  const reader = response.body.getReader()
  let binary = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (binary.length + value.length > 192 * 1024) throw Error('Cover too large.')
      for (const byte of value) binary += String.fromCharCode(byte)
    }
  } finally {
    await reader.cancel()
  }
  if (!binary.startsWith('\xff\xd8\xff')) throw Error('Invalid cover.')
  return btoa(binary)
}
