/**
 * 分兩個資料庫放。
 * 第一場（id 是空字串）留在分活動之前的那個資料庫、用原本的鍵：舊資料不用搬，退回舊版網頁也讀得到。
 * 之後開的活動（鍵前面加 e:<id>:）和活動清單放在另一個：舊版網頁的「重新開始」「放入整包」會清掉整個舊資料庫，碰不到這裡。
 */
import { createStore, get, promisifyRequest, type UseStore } from 'idb-keyval'

const legacy = createStore('batch-template', 'kv')
const extra = createStore('batch-template-events', 'kv')
const storeOf = (id: string) => (id ? extra : legacy)
const INDEX = 'events'
/** 第一場刪掉的記號（它和清單不在同一個資料庫，要在自己那邊留話） */
const GONE = 'gone'
export const FIRST_EVENT_NAME = '第一場活動'

export interface EventEntry { id: string; name: string; createdAt: number; openedAt: number; count: number }

export const prefixOf = (id: string) => (id ? `e:${id}:` : '')
const belongs = (key: string, id: string) =>
  id ? key.startsWith(prefixOf(id)) : key === 'meta' || /^(asset|photo|font):/.test(key)

/** 一筆交易：裡面讀到的和寫下去的之間，別的分頁插不進來 */
function run<T>(store: UseStore, fn: (s: IDBObjectStore) => Promise<T>): Promise<T> {
  return store('readwrite', async (s) => {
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
/** 某一場的內容。交易裡不可以再去等另一個資料庫 */
export const transact = <T>(id: string, fn: (s: IDBObjectStore) => Promise<T>) => run(storeOf(id), fn)
/** 活動清單（和第一場以外的內容） */
export const transactIndex = <T>(fn: (s: IDBObjectStore) => Promise<T>) => run(extra, fn)

export const read = <T>(s: IDBObjectStore, key: string) => promisifyRequest(s.get(key)) as Promise<T | undefined>
export const readIndex = async (s: IDBObjectStore) => (await read<EventEntry[]>(s, INDEX)) ?? []
export const writeIndex = (s: IDBObjectStore, list: EventEntry[]) => { s.put(list, INDEX) }

/** 這一場還在不在。s 要是 transact(id) 給的那個 */
export const exists = async (s: IDBObjectStore, id: string) =>
  id ? (await readIndex(s)).some((e) => e.id === id) : !(await read(s, GONE))

export const getBlob = (id: string, key: string) => get<Blob>(prefixOf(id) + key, storeOf(id))

/** 活動已經被刪掉就不寫，才不會在刪掉之後又長回來 */
export const putBlob = (id: string, key: string, blob: Blob) => transact(id, async (s) => {
  if (await exists(s, id)) s.put(blob, prefixOf(id) + key)
})
export const delBlobs = (id: string, keys: string[]) => transact(id, async (s) => { for (const k of keys) s.delete(prefixOf(id) + k) })

/** 在交易裡清掉某一場的全部內容（不動活動清單） */
export async function deleteEventKeys(s: IDBObjectStore, id: string) {
  const all = (await promisifyRequest(s.getAllKeys())).map(String)
  for (const k of all) if (belongs(k, id)) s.delete(k)
}

/** 整場刪掉 */
export async function removeEvent(id: string) {
  const drop = async (s: IDBObjectStore) => writeIndex(s, (await readIndex(s)).filter((e) => e.id !== id))
  if (id) return transactIndex(async (s) => { await deleteEventKeys(s, id); await drop(s) })
  await transact(id, async (s) => { await deleteEventKeys(s, id); s.put(true, GONE) })
  await transactIndex(drop)
}

interface LegacyMeta { rawRows?: unknown[]; photoFiles?: unknown[]; template?: { layers?: unknown[]; medals?: unknown[] } }

/**
 * 活動清單。每次都看一下舊資料庫：第一次打開分活動的版本，或之後有人用舊版網頁又做了東西，
 * 只要那裡有內容而清單沒有，就登記成第一場。
 */
export async function listEvents(): Promise<EventEntry[]> {
  const { old, gone } = await transact('', async (s) => ({ old: await read<LegacyMeta>(s, 'meta'), gone: !!(await read(s, GONE)) }))
  const hasContent = !!old && !!(old.rawRows?.length || old.photoFiles?.length || old.template?.layers?.length || old.template?.medals?.length)
  if (hasContent && gone) await transact('', async (s) => { s.delete(GONE) })
  return transactIndex(async (s) => {
    const list = await readIndex(s)
    const has = list.some((e) => e.id === '')
    if (hasContent && !has) {
      const now = Date.now()
      list.push({ id: '', name: FIRST_EVENT_NAME, createdAt: now, openedAt: now, count: old!.rawRows?.length ?? 0 })
      writeIndex(s, list)
    } else if (!hasContent && gone && has) {
      const rest = list.filter((e) => e.id !== '')
      writeIndex(s, rest)
      return rest
    }
    return list
  })
}
