import { useEffect, useState } from 'react'
import { Captions, FileVideo, FolderOpen, MonitorPlay, Plus, Sparkles, X } from 'lucide-react'
import { api, desktop } from '../api'
import { captionPrefs, player, setCaptionPrefs, type CaptionPrefs } from '../player'
import { navigate } from '../router'
import { closeMakeSubtitles, isRunning, startSubtitles, useMakeSubtitlesDialog, useSubtitles, type SubtitleTask } from '../subtitles'
import { Button, cx, inputClass, Modal, Toggle } from '../ui'
import { attempt } from './toast'

interface ModelInfo { id: string; label: string; description: string; approxSize: number; installed: boolean }
interface LibraryItem { path: string; title: string; kind: 'video' | 'audio' }

const LANGUAGES: [string, string][] = [
  ['auto', 'Detect automatically'], ['en', 'English'], ['fr', 'French'], ['es', 'Spanish'], ['pt', 'Portuguese'], ['de', 'German'], ['it', 'Italian'],
  ['sw', 'Swahili'], ['ar', 'Arabic'], ['hi', 'Hindi'], ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['ru', 'Russian'], ['tr', 'Turkish'], ['nl', 'Dutch'],
]
const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p

export function MakeSubtitlesHost() {
  const { open, paths: initial } = useMakeSubtitlesDialog()
  const tasks = useSubtitles()
  const [paths, setPaths] = useState<string[]>([])
  const [prefs, setPrefs] = useState<CaptionPrefs>(captionPrefs)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [library, setLibrary] = useState<LibraryItem[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setPaths(initial)
    void api.get<ModelInfo[]>('/api/subtitles/models').then(setModels).catch(() => {})
    void api.get<LibraryItem[]>('/api/player/library?sort=newest').then(setLibrary).catch(() => {})
  }, [open, initial])

  useEffect(() => {
    const wv = (window as any).chrome?.webview
    if (!wv || !open) return
    const handler = (e: MessageEvent) => { if (e.data?.type === 'pickedMedia') setPaths(p => [...new Set([...p, ...(e.data.paths as string[])])]) }
    wv.addEventListener('message', handler)
    return () => wv.removeEventListener('message', handler)
  }, [open])

  const update = (patch: Partial<CaptionPrefs>) => { const next = { ...prefs, ...patch }; setPrefs(next); setCaptionPrefs(next) }
  const model = models.find(m => m.id === prefs.model)
  const start = async () => {
    setBusy(true)
    const ok = await attempt(() => startSubtitles(paths, prefs), paths.length === 1 ? 'Making subtitles…' : `Making subtitles for ${paths.length} files…`)
    setBusy(false)
    if (ok) setPaths([])
  }
  const recent = tasks.slice(0, 6)

  return (
    <Modal open={open} onClose={closeMakeSubtitles} wide title={<span className="flex items-center gap-2"><Captions size={17} className="text-accent" /> Make subtitles</span>} footer={<>
      <span className="mr-auto text-[12px] text-muted">{model && !model.installed ? `First use downloads the ${model.label} model (${Math.round(model.approxSize / 1048576)} MB) once.` : 'Runs on this computer; nothing is uploaded.'}</span>
      <Button variant="ghost" onClick={closeMakeSubtitles}>Close</Button>
      <Button variant="primary" disabled={busy || paths.length === 0} onClick={start}><Sparkles size={15} /> {paths.length > 1 ? `Make ${paths.length} subtitle files` : 'Make subtitle file'}</Button>
    </>}>
      <p className="text-[13px] text-muted">FluxGet listens to the audio and writes an <b className="text-ink-2">.srt</b> file next to each video. Players, including FluxGet, load it automatically.</p>

      <div className="mt-4 space-y-2">
        {paths.map(p => (
          <div key={p} className="flex items-center gap-2 rounded-lg border border-line bg-sunken/50 px-3 py-2 text-[13px]">
            <FileVideo size={15} className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate" title={p}>{fileName(p)}</span>
            <button type="button" aria-label="Remove" onClick={() => setPaths(x => x.filter(y => y !== p))} className="rounded p-1 text-muted hover:bg-line hover:text-ink"><X size={14} /></button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {desktop.available() && <Button size="sm" onClick={() => desktop.send({ type: 'pickMedia' })}><Plus size={14} /> Choose videos…</Button>}
          {library.length > 0 && (
            <select className={inputClass + ' h-8 max-w-xs text-[12.5px]'} value="" onChange={e => e.target.value && setPaths(p => [...new Set([...p, e.target.value])])} aria-label="Add from your downloads">
              <option value="">Add from your downloads…</option>
              {library.map(i => <option key={i.path} value={i.path}>{i.title}</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="text-[12.5px] font-medium text-ink-2">Accuracy
          <select className={inputClass + ' mt-1 h-9 text-[13px]'} value={prefs.model} onChange={e => update({ model: e.target.value })}>
            <option value="tiny">Fastest (Tiny)</option>
            <option value="base">Balanced (Base), recommended</option>
            <option value="small">Most accurate (Small)</option>
          </select>
        </label>
        <label className="text-[12.5px] font-medium text-ink-2">Spoken language
          <select className={inputClass + ' mt-1 h-9 text-[13px]'} value={prefs.language} onChange={e => update({ language: e.target.value })}>
            {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="text-[12.5px] font-medium text-ink-2">Speed
          <select className={inputClass + ' mt-1 h-9 text-[13px]'} value={prefs.speed} onChange={e => update({ speed: e.target.value as CaptionPrefs['speed'] })}>
            <option value="quiet">Cool and quiet</option>
            <option value="balanced">Balanced</option>
            <option value="fast">Fastest (uses most cores)</option>
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-ink-2"><Toggle label="Translate to English" checked={prefs.translate} onChange={v => update({ translate: v })} /> Translate to English</label>
      </div>

      {recent.length > 0 && (
        <div className="mt-6">
          <div className="mb-2 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">Subtitle files</div>
          <div className="space-y-2">{recent.map(t => <TaskRow key={t.id} t={t} />)}</div>
        </div>
      )}
    </Modal>
  )
}

function TaskRow({ t }: { t: SubtitleTask }) {
  const running = isRunning(t)
  return (
    <div className="rounded-lg border border-line px-3 py-2.5">
      <div className="flex items-center gap-2 text-[13px]">
        <span className="min-w-0 flex-1 truncate font-medium" title={t.mediaPath}>{t.name}</span>
        {running && <button type="button" onClick={() => attempt(() => api.post(`/api/subtitles/tasks/${t.id}/cancel`))} className="text-[12px] text-muted hover:text-ink">Cancel</button>}
        {t.status === 'done' && desktop.available() && <>
          <button type="button" title="Play with subtitles" onClick={() => { player('openPaths', { paths: [t.mediaPath] }); closeMakeSubtitles(); navigate('player') }} className="rounded p-1 text-muted hover:bg-sunken hover:text-ink"><MonitorPlay size={15} /></button>
          <button type="button" title="Show in folder" onClick={() => attempt(() => api.post(`/api/subtitles/tasks/${t.id}/reveal`))} className="rounded p-1 text-muted hover:bg-sunken hover:text-ink"><FolderOpen size={15} /></button>
        </>}
      </div>
      <div className={cx('mt-1 text-[12px]', t.status === 'failed' ? 'text-bad' : 'text-muted')}>
        {t.status === 'failed' ? t.error : t.status === 'queued' ? 'Waiting for the current file to finish' : t.status === 'cancelled' ? 'Cancelled' : t.detail}
      </div>
      {running && <div className="mt-2 h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${Math.max(2, Math.round(t.progress * 100))}%` }} /></div>}
    </div>
  )
}
