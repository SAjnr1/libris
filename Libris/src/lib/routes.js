// The account pages live at #/login, #/signup, #/account and #/logout, so they
// can be opened and linked directly without a router library.
const AUTH_ROUTES = [
  'login',
  'signup',
  'account',
  'logout',
  'author',
  'author-login',
  'author-signup',
  'author-account',
  'author-logout',
  'admin',
  'admin-login',
  'admin-logout',
  'admin-dashboard',
]

export function authRouteFromHash(hash = window.location.hash) {
  const name = String(hash).replace(/^#\/?/, '').toLowerCase()
  return AUTH_ROUTES.includes(name) ? name : null
}

export function goAuth(route) {
  if (route) window.location.hash = `#/${route}`
  else window.history.replaceState(null, '', window.location.pathname + window.location.search)
  // replaceState() is silent, so tell the app the route changed either way.
  window.dispatchEvent(new Event('libris:auth'))
}
