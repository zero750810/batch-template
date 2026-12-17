import { createStore, del, get, keys, set, clear } from 'idb-keyval'

const db = createStore('batch-template', 'kv')

export const putBlob = (key: string, blob: Blob) => set(key, blob, db)
export const getBlob = (key: string) => get<Blob>(key, db)
export const delBlob = (key: string) => del(key, db)
export const putMeta = (meta: unknown) => set('meta', meta, db)
export const getMeta = <T>() => get<T>('meta', db)
export const allKeys = async () => (await keys(db)).map(String)
export const clearAllStorage = () => clear(db)
