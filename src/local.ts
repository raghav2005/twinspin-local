import type { Status } from './contracts'
const browserKey = 'twinspin.browser'
export const paired = () => !!localStorage.getItem(browserKey)
export async function call<T = Status>(action: string, data: unknown = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/' + action, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + (localStorage.getItem(browserKey) || ''),
      },
      body: JSON.stringify(data),
    })
  } catch {
    throw Error('Twinspin is offline. Start the local service and try again.')
  }
  if (response.status === 401) {
    localStorage.removeItem(browserKey)
    window.dispatchEvent(new Event('unpaired'))
  }
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Local request failed.')
  return result
}
export async function pair(code: string) {
  const { token } = await call<{ token: string }>('pair', { code })
  localStorage.setItem(browserKey, token)
}
export async function signOut(all = false) {
  await call(all ? 'revoke' : 'signout')
  localStorage.removeItem(browserKey)
  window.dispatchEvent(new Event('unpaired'))
}
