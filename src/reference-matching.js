const API_URL = 'https://api.scite.ai'

// Limits of /search/match_reference, which counts characters rather than UTF-16 units
const MAX_TITLE_LENGTH = 128
const MAX_FIRST_AUTHOR_LENGTH = 30

const fits = (value, maxLength) => Boolean(value) && [...value].length <= maxLength

export const matchReference = async ({
  title,
  firstAuthor
} = {}) => {
  // Skip rather than truncate, as a truncated title can match the wrong paper
  if (!fits(title, MAX_TITLE_LENGTH) || !fits(firstAuthor, MAX_FIRST_AUTHOR_LENGTH)) {
    return null
  }

  const url = new URL(`${API_URL}/search/match_reference`)

  const params = new URLSearchParams({
    title,
    first_author: firstAuthor
  })
  url.search = params.toString()
  try {
    const result = await window.fetch(url.href)
    if (!result.ok) {
      return null
    }
    const data = await result.json()
    return data
  } catch (e) {
    return null
  }
}
