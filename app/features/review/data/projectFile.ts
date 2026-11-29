const CHUNK_SIZE = 24_576 // Divisible by three, so each base64 chunk can be concatenated.

export function encodePdf(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let encoded = ''
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    encoded += btoa(String.fromCharCode(...bytes.subarray(offset, offset + CHUNK_SIZE)))
  }
  return encoded
}

export function decodePdf(encoded: unknown): ArrayBuffer {
  if (typeof encoded !== 'string' || !encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) throw new Error('Invalid PDF data')
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  const header = String.fromCharCode(...bytes.subarray(0, Math.min(1024, bytes.length)))
  if (!header.includes('%PDF-')) throw new Error('Project does not contain a PDF')
  return bytes.buffer
}
