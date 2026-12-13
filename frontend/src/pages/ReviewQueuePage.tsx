import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { projectApi } from '../services/api'
import type { Clip, Project } from '../store/useProjectStore'
import { Btn, Icon } from '../ui'

type Approval = 'pending' | 'approved' | 'rejected'

function formatDate(value?: string) {
  if (!value) return 'Datum onbekend'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Datum onbekend'
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function approvalLabel(status?: Approval) {
  if (status === 'approved') return 'Goedgekeurd'
  if (status === 'rejected') return 'Afgekeurd'
  return 'Nog te beoordelen'
}

function ClipReviewCard({ project, clip, onApproval }: {
  project: Project
  clip: Clip
  onApproval: (projectId: string, clipId: string, status: Approval) => Promise<void>
}) {
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [saving, setSaving] = useState<Approval | null>(null)
  const [error, setError] = useState('')
  const status = clip.approval_status || 'pending'

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const loadPreview = async () => {
    if (previewUrl || previewLoading) return
    setPreviewLoading(true)
    setError('')
    try {
      const blob = await projectApi.downloadClip(project.id, clip.id)
      setPreviewUrl(URL.createObjectURL(blob))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'De preview kon niet worden geladen.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const choose = async (next: Approval) => {
    setSaving(next)
    setError('')
    try {
      await onApproval(project.id, clip.id, next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Je keuze kon niet worden opgeslagen.')
    } finally {
      setSaving(null)
    }
  }

  return (
    <article className="poeky-clip-card">
      <div className="poeky-clip-preview">
        {previewUrl
          ? <video src={previewUrl} controls playsInline preload="metadata" />
          : <button type="button" className="poeky-preview-load" onClick={() => void loadPreview()} disabled={previewLoading}>
              <span className="poeky-card-play"><Icon.Play size={20} /></span>
              <span>{previewLoading ? 'Preview laden…' : 'Bekijk clip'}</span>
            </button>}
      </div>
      <div className="poeky-clip-body">
        <div className="poeky-clip-meta">
          <span className={`poeky-approval-pill is-${status}`}><i />{approvalLabel(status)}</span>
          <span>{clip.duration ? `${Math.round(clip.duration)} sec` : ''}</span>
        </div>
        <h3 title={clip.generated_title || clip.title}>{clip.generated_title || clip.title || 'Naamloze clip'}</h3>
        <p>{clip.start_time} – {clip.end_time}{clip.final_score ? ` · Score ${clip.final_score.toFixed(1)}` : ''}</p>
        {clip.recommend_reason && <p className="poeky-clip-reason">{clip.recommend_reason}</p>}
        {error && <p className="poeky-clip-error" role="alert">{error}</p>}
        <div className="poeky-clip-actions">
          <Btn size="sm" disabled={!!saving || status === 'rejected'} onClick={() => void choose('rejected')}>{saving === 'rejected' ? 'Opslaan…' : 'Afkeuren'}</Btn>
          <Btn size="sm" variant="cta" disabled={!!saving || status === 'approved'} onClick={() => void choose('approved')}>{saving === 'approved' ? 'Opslaan…' : 'Goedkeuren'}</Btn>
        </div>
        {(status !== 'pending') && <button type="button" className="poeky-reset-approval" disabled={!!saving} onClick={() => void choose('pending')}>Terugzetten naar review</button>}
      </div>
    </article>
  )
}

export default function ReviewQueuePage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [clipsByProject, setClipsByProject] = useState<Record<string, Clip[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await projectApi.getProjects()
      const completed = (Array.isArray(result) ? result : []).filter(project => project.status === 'completed')
      setProjects(completed)
      const entries = await Promise.all(completed.map(async project => {
        try {
          return [project.id, await projectApi.getClips(project.id)] as const
        } catch {
          return [project.id, [] as Clip[]] as const
        }
      }))
      setClipsByProject(Object.fromEntries(entries))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'De projecten konden niet worden geladen.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const allClips = useMemo(() => projects.flatMap(project =>
    (clipsByProject[project.id] || []).map(clip => ({ project, clip: { ...clip, approval_status: clip.approval_status || 'pending' as Approval } })),
  ), [projects, clipsByProject])

  const visibleClips = filter === 'all'
    ? allClips
    : allClips.filter(item => (item.clip.approval_status || 'pending') === filter)

  const pendingCount = allClips.filter(item => !item.clip.approval_status || item.clip.approval_status === 'pending').length
  const approvedCount = allClips.filter(item => item.clip.approval_status === 'approved').length
  const rejectedCount = allClips.filter(item => item.clip.approval_status === 'rejected').length

  const updateApproval = async (projectId: string, clipId: string, status: Approval) => {
    await projectApi.setClipApproval(clipId, status)
    setClipsByProject(current => ({
      ...current,
      [projectId]: (current[projectId] || []).map(clip => clip.id === clipId ? { ...clip, approval_status: status } : clip),
    }))
  }

  return (
    <main className="ac-page poeky-review-page">
      <section className="poeky-review-hero">
        <div className="poeky-review-kicker"><span className="poeky-live-dot" /> JOUW CONTENT WORKSPACE</div>
        <div className="poeky-review-heading">
          <div>
            <h1>Review je clips</h1>
            <p>Bekijk elke gegenereerde clip. Keur alleen de fragmenten goed die jij wilt bewaren.</p>
          </div>
          <Btn variant="cta" onClick={() => navigate('/')}>＋ Nieuwe video toevoegen</Btn>
        </div>
        <div className="poeky-review-stats">
          <div><strong>{allClips.length}</strong><span>Clips gevonden</span></div>
          <div><strong>{pendingCount}</strong><span>Wachten op review</span></div>
          <div><strong>{approvedCount}</strong><span>Goedgekeurd</span></div>
          <div><strong>{rejectedCount}</strong><span>Afgekeurd</span></div>
        </div>
      </section>

      <section className="poeky-review-list">
        <div className="poeky-review-list-head">
          <div>
            <h2>Jouw clips</h2>
            <p>Laad een preview, bekijk het fragment en sla je beslissing op.</p>
          </div>
          <div className="poeky-review-filters" role="group" aria-label="Clipstatus filter">
            {(['all', 'pending', 'approved', 'rejected'] as const).map(value => (
              <button type="button" key={value} className={filter === value ? 'is-active' : ''} onClick={() => setFilter(value)}>
                {value === 'all' ? 'Alle clips' : value === 'pending' ? 'Te beoordelen' : value === 'approved' ? 'Goedgekeurd' : 'Afgekeurd'}
              </button>
            ))}
            <button type="button" className="poeky-refresh" onClick={() => void load()} disabled={loading} aria-label="Vernieuwen" title="Vernieuwen"><Icon.Refresh size={15} /></button>
          </div>
        </div>

        {loading && <div className="poeky-review-state" role="status">Je clips worden opgehaald…</div>}
        {!loading && error && (
          <div className="poeky-review-state poeky-review-error" role="alert">
            <strong>Ophalen is niet gelukt</strong><span>{error}</span><Btn size="sm" onClick={() => void load()}>Opnieuw proberen</Btn>
          </div>
        )}
        {!loading && !error && allClips.length === 0 && (
          <div className="poeky-review-empty">
            <div className="poeky-empty-icon"><Icon.Play size={22} /></div>
            <h3>Je eerste clips verschijnen hier</h3>
            <p>Voeg een YouTube-link of videobestand toe. Zodra de verwerking klaar is, kun je de losse clips hier bekijken en beoordelen.</p>
            <Btn variant="cta" onClick={() => navigate('/')}>YouTube-link toevoegen</Btn>
          </div>
        )}
        {!loading && !error && allClips.length > 0 && visibleClips.length === 0 && (
          <div className="poeky-review-state">Geen clips met deze status.</div>
        )}
        {!loading && !error && visibleClips.length > 0 && (
          <div className="poeky-review-clips">
            {visibleClips.map(({ project, clip }) => (
              <div key={clip.id} className="poeky-review-clip-group">
                <div className="poeky-review-project-label">
                  <div><strong>{project.name}</strong><span>{formatDate(project.completed_at || project.updated_at || project.created_at)}</span></div>
                  <button type="button" onClick={() => navigate(`/project/${project.id}`)}>Project openen →</button>
                </div>
                <ClipReviewCard project={project} clip={clip} onApproval={updateApproval} />
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="poeky-review-footnote">Je reviewkeuzes worden opgeslagen. Publiceren blijft een aparte stap; deze goedkeuring is op dit moment nog geen publicatiebeveiliging.</p>
    </main>
  )
}
