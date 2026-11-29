import type { FileBufferReadResult } from '../types/review.ts'

export async function readFileBuffer(file: Pick<File, 'arrayBuffer'>): Promise<FileBufferReadResult> {
  try { return { data: await file.arrayBuffer() } }
  catch (error) { return { error } }
}
