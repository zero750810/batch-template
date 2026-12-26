/**
 * 所有活動放在同一個 IndexedDB 表裡。
 * 第一場（id 是空字串）沿用分活動之前的鍵：meta、asset:、photo:、font:，舊資料不用搬，退回舊版網頁也讀得到。
 * 之後開的活動，鍵前面加 e:<id>:。活動清單存在 events。
 */
import { createStore, get, promisifyRequest } from 'idb-keyval'

const db = createStore('batch-template', 'kv')
const INDEX = 'events'
export const FIRST_EVENT_NAME = '第一場活動'

export interface EventEntry { id: string; name: string; createdAt: number; openedAt: number; count: number }

export const prefixOf = (id: string) => (id ? `e:${id}:` : '')
const belongs = (key: string, id: string) =>
  id ? key.startsWith(prefixOf(id)) : key === 'meta' || /^(asset|photo|font):/.test(key)

/** 一筆交易：裡面讀到的和寫下去的之間，別的分頁插不進來 */
export function transact<T>(fn: (s: IDBObjectStore) => Promise<T>): Promise<T> {
  return db('readwrite', async (s) => {
    const done = promisifyRequest(s.transaction)
    done.catch(() => {})
    let out: T
    try { out = await fn(s) } catch (e) {
      try { s.transaction.abort() } catch { /* 已經結束了 */ }
      throw e
    }
    await done
    return out
  })
}

export const read = <T>(s: IDBObjectStore, key: string) => promisifyRequest(s.get(key)) as Promise<T | undefined>
export const readIndex = async (s: IDBObjectStore) => (await read<EventEntry[]>(s, INDEX)) ?? []
export const writeIndex = (s: IDBObjectStore, list: EventEntry[]) => { s.put(list, INDEX) }

export const getBlob = (id: string, key: string) => get<Blob>(prefixOf(id) + key, db)

/** 活動已經被刪掉就不寫，才不會在刪掉之後又長回來 */
export const putBlob = (id: string, key: string, blob: Blob) => transact(async (s) => {
  if ((await readIndex(s)).some((e) => e.id === id)) s.put(blob, prefixOf(id) + key)
})
export const delBlob = (id: string, key: string) => transact(async (s) => { s.delete(prefixOf(id) + key) })

/** 在交易裡清掉某一場的全部東西（不動活動清單） */
export async function deleteEventKeys(s: IDBObjectStore, id: string) {
  const all = (await promisifyRequest(s.getAllKeys())).map(String)
  for (const k of all) if (belongs(k, id)) s.delete(k)
}

interface LegacyMeta { rawRows?: unknown[]; photoFiles?: unknown[]; template?: { layers?: unknown[]; medals?: unknown[] } }

/** 活動清單。第一次打開分活動的版本時，原本存著的內容登記成第一場 */
export function listEvents(): Promise<EventEntry[]> {
  return transact(async (s) => {
    const list = await read<EventEntry[]>(s, INDEX)
    if (list) return list
    const old = await read<LegacyMeta>(s, 'meta')
    const hasContent = !!old && !!(old.rawRows?.length || old.photoFiles?.length || old.template?.layers?.length || old.template?.medals?.length)
    const now = Date.now()
    const first: EventEntry[] = hasContent ? [{ id: '', name: FIRST_EVENT_NAME, createdAt: now, openedAt: now, count: old!.rawRows?.length ?? 0 }] : []
    writeIndex(s, first)
    return first
  })
}
