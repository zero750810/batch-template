import { createStore, del, get, keys, promisifyRequest, set, clear } from 'idb-keyval'

const db = createStore('batch-template', 'kv')

export const putBlob = (key: string, blob: Blob) => set(key, blob, db)
export const getBlob = (key: string) => get<Blob>(key, db)
export const delBlob = (key: string) => del(key, db)
export const putMeta = (meta: unknown) => set('meta', meta, db)
export const getMeta = <T>() => get<T>('meta', db)
export const allKeys = async () => (await keys(db)).map(String)
export const clearAllStorage = () => clear(db)
/** 全部換新：清掉舊的和寫入新的是同一筆交易，中途關掉分頁也只會是全舊或全新 */
export const replaceAll = (items: Iterable<[string, unknown]>) => db('readwrite', (s) => {
  s.clear()
  for (const [k, v] of items) s.put(v, k)
  return promisifyRequest(s.transaction)
})
