import { AxiosHeaders, type AxiosResponse } from 'axios'

export function axiosResponse<T>(data: T): AxiosResponse<T, unknown> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() }
  }
}
