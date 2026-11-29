const DATABASE = 'paper-review-files'
const STORE = 'pdfs'

export interface StoredPdf {
  key: string
  name: string
  data: ArrayBuffer
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode)
      const request = operation(transaction.objectStore(STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      transaction.onerror = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

export function storePdf(key: string, name: string, data: ArrayBuffer): Promise<IDBValidKey> {
  return withStore('readwrite', store => store.put({ key, name, data }))
}

export function readPdf(key: string): Promise<StoredPdf | undefined> {
  return withStore('readonly', store => store.get(key))
}
