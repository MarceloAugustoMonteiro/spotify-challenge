import axios, { type AxiosRequestConfig } from 'axios'

export const SPOTIFY_TIMEOUT_MS = 10_000

export const spotifyClient = {
  get<T>(url: string, config: AxiosRequestConfig) {
    return axios.get<T>(url, { ...config, timeout: SPOTIFY_TIMEOUT_MS })
  },
  post<T>(url: string, body: unknown, config: AxiosRequestConfig) {
    return axios.post<T>(url, body, { ...config, timeout: SPOTIFY_TIMEOUT_MS })
  },
  delete(url: string, config: AxiosRequestConfig) {
    return axios.delete<void>(url, { ...config, timeout: SPOTIFY_TIMEOUT_MS })
  }
}
