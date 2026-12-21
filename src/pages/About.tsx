import { useState } from 'react'
import { FEST, PEOPLE, type Person } from '../data/festData'
import { LoadImg } from '../ui/Loading'
import SubPageLayout from './SubPageLayout'
import '../styles/page-about.css'

const LINEUP: { kind: Person['kind']; label: string }[] = [
  { kind: 'tech-panel', label: 'Tech panel' },
  { kind: 'artist', label: 'Artists' },
  { kind: 'influencer', label: 'Influencers' },
]

export default function About() {
  const [kind, setKind] = useState<Person['kind']>('tech-panel')

  return (
    <SubPageLayout path="/about" eyebrow="Mission briefing" title="About Tekron"
      brief={`${FEST.tagline}. Tekron 3.0 is hosted by ${FEST.hosts}; dates are ${FEST.dates}.`}>
      <section aria-labelledby="about-h">
        <h2 id="about-h" className="pg-h2">What Tekron is</h2>
        <p className="pg-text about-intro">{FEST.intro}</p>
        <div className="mt-7 grid gap-4 md:grid-cols-2">
          {[['Vision', FEST.vision], ['Mission', FEST.mission]].map(([label, text]) => (
            <article key={label} className="pg-card">
              <h3 className="pg-label">{label}</h3>
              <p className="pg-text">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="stats-h">
        <h2 id="stats-h" className="pg-h2">Tekron in numbers</h2>
        <dl className="about-stats">
          {FEST.stats.map((s) => (
            <div key={s.label} className="pg-card about-stat">
              <dt>{s.label}</dt>
              {/* Michroma draws the rupee sign wrongly, so it gets the body face */}
              <dd>{s.value.startsWith('₹') ? <><span className="about-rupee">₹</span>{s.value.slice(1)}</> : s.value}</dd>
            </div>
          ))}
        </dl>
        <p className="pg-muted mt-3 text-sm">Totals are from Tekron 2.0.</p>
      </section>

      <section aria-labelledby="lineup-h">
        <h2 id="lineup-h" className="pg-h2">Lineup</h2>
        <p className="pg-muted mb-5 text-sm">Tekron 2.0 lineup; the 3.0 lineup is announced closer to the fest.</p>
        <div className="pg-tabs mb-5" role="tablist" aria-label="Lineup">
          {LINEUP.map((t) => (
            <button key={t.kind} type="button" role="tab" id={`tab-${t.kind}`} aria-controls="lineup-panel" aria-selected={kind === t.kind} className="pg-tab" onClick={() => setKind(t.kind)}>
              {t.label} <span className="pg-muted">{PEOPLE.filter((p) => p.kind === t.kind).length}</span>
            </button>
          ))}
        </div>
        <div id="lineup-panel" role="tabpanel" aria-labelledby={`tab-${kind}`} className="about-lineup">
          {PEOPLE.filter((p) => p.kind === kind).map((p) => (
            <article key={p.name} className="pg-card about-person">
              <LoadImg className="pg-portrait" src={p.image} alt={p.name} loading="lazy" />
              <h3>
                {p.link
                  ? <a href={p.link} target="_blank" rel="noreferrer" aria-label={`${p.name}, profile (opens in a new tab)`}>{p.name}</a>
                  : p.name}
              </h3>
              <p className="about-role">{p.role}{p.note && ` (${p.note})`}</p>
              {p.bio && <p className="about-bio">{p.bio}</p>}
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="venue-h">
        <h2 id="venue-h" className="pg-h2">Campus and venue</h2>
        <div className="pg-card about-venue">
          <address>
            <strong>{FEST.venue.name}</strong>
            <span>{FEST.venue.campus}</span>
            <span>{FEST.venue.address}</span>
            <span className="pg-muted">Hosted by {FEST.hosts}</span>
          </address>
          <div className="about-logos">
            <span><img src="/images/mirrored/logos/newton_logo.webp" alt="Newton School of Technology" width={480} height={120} loading="lazy" /></span>
            <span><img src="/images/mirrored/logos/adypu_logo.webp" alt="Ajeenkya DY Patil University" width={480} height={139} loading="lazy" /></span>
          </div>
        </div>
      </section>
    </SubPageLayout>
  )
}
