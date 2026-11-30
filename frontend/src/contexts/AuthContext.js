const STORAGE_KEY = 'convo-user'

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
  } catch {
    return null
  }
}

export const saveStoredUser = (user) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
}

export const clearStoredUser = () => {
  localStorage.removeItem(STORAGE_KEY)
}
