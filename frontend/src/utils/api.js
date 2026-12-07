const fallbackBackendUrl = import.meta.env.PROD ? window.location.origin : 'http://localhost:8000'
const BACKEND_URL=(import.meta.env.VITE_BACKEND_URL||fallbackBackendUrl).replace(/\/$/,'')

export const API_URL = `${BACKEND_URL}/api/user`
export const SOCKET_URL = BACKEND_URL
export const AI_API_URL = `${BACKEND_URL}/api/intelligence`

const getToken = () => {
  try {
    return JSON.parse(localStorage.getItem('convo-user') || 'null')?.token
  } catch {
    return null
  }
}

const headers = (includeJson=true) => ({
  ...(includeJson ? {'Content-Type':'application/json'} : {}),
  ...(getToken() ? {Authorization:`Bearer ${getToken()}`} : {}),
})

export const requestJson = async (url, options={}) => {
  const response = await fetch(url, {
    ...options,
    headers:{...headers(Boolean(options.body)),...options.headers},
  })
  const result = await response.json().catch(()=>({}))
  if (!response.ok) throw new Error(result.message || 'Unable to complete the request')
  return result
}

export const postJson = async (path, payload) => {
  const response = await fetch(`${API_URL}/${path}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(payload),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Unable to continue')
  return result
}
