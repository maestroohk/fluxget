import { useSyncExternalStore } from 'react'
import { api } from './api'
import { toast } from './components/toast'

export interface SubtitleTask {
  id: string
  mediaPath: string
  name: string
  model: string
  language: string
  translate: boolean
  speed: string
  durationMs: number
  status: 'queued' | 'model' | 'audio' | 'transcribing' | 'done' | 'failed' | 'cancelled'
  progress: number
  detail: string | null
  outputPath: string | null
  detectedLanguage: string | null
  segments: number
  error: string | null
  elapsedMs: number
}

export const isRunning = (t: SubtitleTask) => t.status === 'queued' || t.status === 'model' || t.status === 'audio' || t.status === 'transcribing'

let tasks: SubtitleTask[] = []
let dialog: { open: boolean; paths: string[] } = { open: false, paths: [] }
const subs = new Set<() => void>()
const emit = () => subs.forEach(s => s())
const announced = new Set<string>()
let timer = 0

export function openMakeSubtitles(paths: string[] = []) {
  dialog = { open: true, paths }
  emit()
  void refresh()
}

export function closeMakeSubtitles() {
  dialog = { open: false, paths: [] }
  emit()
}

export async function refresh() {
  try {
    const next = await api.get<SubtitleTask[]>('/api/subtitles/tasks')
    for (const t of next) {
      if (announced.has(t.id)) continue
      if (t.status === 'done') { announced.add(t.id); if (tasks.some(o => o.id === t.id && isRunning(o))) toast(`Subtitles ready: ${t.name}`, 'ok') }
      if (t.status === 'failed') { announced.add(t.id); if (tasks.some(o => o.id === t.id && isRunning(o))) toast(`Subtitles failed: ${t.error ?? t.name}`, 'bad') }
    }
    tasks = next
    emit()
  } catch { /* offline: try again on the next tick */ }
  window.clearTimeout(timer)
  if (tasks.some(isRunning) || dialog.open) timer = window.setTimeout(() => void refresh(), tasks.some(isRunning) ? 1200 : 4000)
}

export async function startSubtitles(paths: string[], options: { model: string; language: string; translate: boolean; speed: string }) {
  for (const path of paths) await api.post('/api/subtitles/generate', { path, ...options })
  await refresh()
}

export function useSubtitles() {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => tasks)
}

export function useMakeSubtitlesDialog() {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb) }, () => dialog)
}
