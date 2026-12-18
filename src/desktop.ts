const theme = 'twinspin.appearance'
export function appearance(value = localStorage.getItem(theme) || 'system') {
  const media = matchMedia('(prefers-color-scheme: dark)')
  document.documentElement.dataset.theme = (value === 'system' ? media.matches : value === 'dark')
    ? 'dark'
    : 'light'
  localStorage.setItem(theme, value)
  media.onchange = () => appearance()
  return value
}
export async function latest(current: string) {
  const r = await fetch('https://api.github.com/repos/raghav2005/twinspin-local/releases/latest', {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!r.ok) throw Error('GitHub update check failed.')
  const tag = (await r.json()).tag_name
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw Error('Unexpected release tag.')
  return tag.localeCompare('v' + current, 'en', { numeric: true }) > 0
    ? 'Update available · ' + tag
    : 'You have the latest version.'
}
