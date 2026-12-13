import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { projectApi } from '../services/api'
import type { Project } from '../store/useProjectStore'
import { Btn, Icon } from '../ui'

function formatDate(value?: string) {
  if (!value) return 'Datum onbekend'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Datum onbekend'
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function clipCount(project: Project) {
  return project.total_clips ?? project.clips?.length ?? 0
}

export default function ReviewQueuePage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'with-clips'>('all')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await projectApi.getProjects()
      setProjects(Array.isArray(result) ? result : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'De projecten konden niet worden geladen.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const readyProjects = useMemo(() => projects
    .filter(project => project.status === 'completed')
    .sort((a, b) => new Date(b.completed_at || b.updated_at || b.created_at).getTime() - new Date(a.completed_at || a.updated_at || a.created_at).getTime()), [projects])

  const visibleProjects = filter === 'with-clips'
    ? readyProjects.filter(project => clipCount(project) > 0)
    : readyProjects

  const totalClips = readyProjects.reduce((sum, project) => sum + clipCount(project), 0)

  return (
    <main className="ac-page poeky-review-page">
      <section className="poeky-review-hero">
        <div className="poeky-review-kicker"><span className="poeky-live-dot" /> JOUW CONTENT WORKSPACE</div>
        <div className="poeky-review-heading">
          <div>
            <h1>Review je clips</h1>
            <p>Je video’s zijn klaar. Bekijk de resultaten en bepaal zelf wat de volgende stap is.</p>
          </div>
          <Btn variant="cta" onClick={() => navigate('/')}>＋ Nieuwe video toevoegen</Btn>
        </div>
        <div className="poeky-review-stats">
          <div><strong>{readyProjects.length}</strong><span>Afgeronde projecten</span></div>
          <div><strong>{totalClips}</strong><span>Clips beschikbaar</span></div>
          <div><strong>0</strong><span>Automatische publicaties vanuit review</span></div>
        </div>
      </section>

      <section className="poeky-review-list">
        <div className="poeky-review-list-head">
          <div>
            <h2>Beschikbaar voor review</h2>
            <p>Open een project om de gegenereerde fragmenten te bekijken, aan te passen en te exporteren.</p>
          </div>
          <div className="poeky-review-filters" role="group" aria-label="Projectfilter">
            <button type="button" className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>Alle projecten</button>
            <button type="button" className={filter === 'with-clips' ? 'is-active' : ''} onClick={() => setFilter('with-clips')}>Met clips</button>
            <button type="button" className="poeky-refresh" onClick={() => void load()} disabled={loading} aria-label="Vernieuwen" title="Vernieuwen"><Icon.Refresh size={15} /></button>
          </div>
        </div>

        {loading && <div className="poeky-review-state" role="status">Je projecten worden opgehaald…</div>}
        {!loading && error && (
          <div className="poeky-review-state poeky-review-error" role="alert">
            <strong>Ophalen is niet gelukt</strong><span>{error}</span><Btn size="sm" onClick={() => void load()}>Opnieuw proberen</Btn>
          </div>
        )}
        {!loading && !error && visibleProjects.length === 0 && (
          <div className="poeky-review-empty">
            <div className="poeky-empty-icon"><Icon.Play size={22} /></div>
            <h3>{readyProjects.length ? 'Geen projecten met clips gevonden' : 'Je eerste clips verschijnen hier'}</h3>
            <p>{readyProjects.length ? 'Kies ‘Alle projecten’ of maak eerst nieuwe clips.' : 'Voeg een video toe. Zodra Poeky Clips klaar is met genereren, kun je de resultaten hier terugvinden.'}</p>
            <Btn variant="cta" onClick={() => navigate('/')}>Video toevoegen</Btn>
          </div>
        )}
        {!loading && !error && visibleProjects.length > 0 && (
          <div className="poeky-review-grid">
            {visibleProjects.map(project => {
              const count = clipCount(project)
              const source = project.source_url || ''
              let host = ''
              try { host = source ? new URL(source).hostname.replace(/^www\./, '') : '' } catch { host = '' }
              return (
                <article className="poeky-review-card" key={project.id}>
                  <div className="poeky-review-card-art">
                    <div className="poeky-card-play"><Icon.Play size={20} /></div>
                    <span className="poeky-card-format">AI CLIPS</span>
                    <span className="poeky-card-count">{count} {count === 1 ? 'clip' : 'clips'}</span>
                  </div>
                  <div className="poeky-review-card-body">
                    <div className="poeky-card-meta"><span className="poeky-ready-pill"><i /> Klaar om te bekijken</span><span>{formatDate(project.completed_at || project.updated_at || project.created_at)}</span></div>
                    <h3 title={project.name}>{project.name || 'Naamloos project'}</h3>
                    <p>{host ? `Bron: ${host}` : project.source_file ? 'Bron: geüpload videobestand' : 'Videoproject'} · {count} {count === 1 ? 'resultaat' : 'resultaten'}</p>
                    <div className="poeky-card-actions">
                      <Btn variant="cta" onClick={() => navigate(`/project/${project.id}`)}>Clips bekijken <span aria-hidden="true">→</span></Btn>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
      <p className="poeky-review-footnote">Poeky Clips publiceert niets automatisch vanuit deze inbox. Je kunt je resultaten eerst bekijken en zelf bepalen wat je ermee doet.</p>
    </main>
  )
}
