export type FileBufferReadResult = { data: ArrayBuffer } | { error: unknown }

export async function readFileBuffer(file: Pick<File, 'arrayBuffer'>): Promise<FileBufferReadResult> {
  try { return { data: await file.arrayBuffer() } }
  catch (error) { return { error } }
}
