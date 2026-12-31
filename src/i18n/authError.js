// ApiResponse.message contains both zh and en. Older endpoints may return a string.
export function authError(error, locale, fallback) {
  const data = error?.response?.data
  const message = typeof data === 'string' ? data : data?.msg || data?.message
  if (typeof message === 'string') return message || fallback
  const language = locale === 'en' ? 'en' : 'zh'
  return message?.[language] || message?.zh || message?.en || fallback
}
