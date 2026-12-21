import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FEST, FOOD_STALLS, PARTNERS, SPONSOR_TIERS } from '../data/festData'
import { LoadImg } from '../ui/Loading'
import SubPageLayout from './SubPageLayout'
import '../styles/page-sponsors.css'

// Plate size steps down with the tier
const TIERS = [
  { tier: 'Associate partner', title: 'Associate partner', size: 'lg' },
  { tier: 'Partner', title: 'Partners', size: 'md' },
  { tier: 'Collaborator', title: 'Collaborators', size: 'sm' },
] as const

// White artwork on transparency: needs the dark plate
const ON_DARK = new Set(['Prera'])

function Logo({ name, logo, size }: { name: string; logo: string; size: 'lg' | 'md' | 'sm' }) {
  return (
    <figure className={`pg-card spon-tile spon-${size}`}>
      <span className={ON_DARK.has(name) ? 'spon-plate spon-plate-dark' : 'spon-plate'}>
        <LoadImg src={logo} alt="" loading="lazy" />
      </span>
      <figcaption>{name}</figcaption>
    </figure>
  )
}

export default function Sponsors() {
  const [open, setOpen] = useState<string[]>([])

  return (
    <SubPageLayout path="/sponsors" eyebrow="Allied partners" title="Sponsors"
      brief="The brands and communities that backed the fest, and the ways yours can join Tekron 3.0.">
      {TIERS.map(({ tier, title, size }) => (
        <section key={tier} aria-labelledby={`spon-${size}`}>
          <h2 id={`spon-${size}`} className="pg-h2">{title}</h2>
          <div className={`spon-grid spon-grid-${size}`}>
            {PARTNERS.filter((p) => p.tier === tier).map((p) => <Logo key={p.name} name={p.name} logo={p.logo} size={size} />)}
          </div>
        </section>
      ))}

      <section aria-labelledby="spon-food">
        <h2 id="spon-food" className="pg-h2">Food court partners</h2>
        <div className="spon-grid spon-grid-sm">
          {FOOD_STALLS.map((f) => <Logo key={f.name} name={f.name} logo={f.logo} size="sm" />)}
        </div>
      </section>

      <section aria-labelledby="spon-tiers">
        <h2 id="spon-tiers" className="pg-h2">Sponsorship tiers</h2>
        <p className="pg-muted mb-5">Tiers and prices are from Tekron 2.0.</p>
        <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SPONSOR_TIERS.map((t, i) => {
            const all = open.includes(t.name)
            return (
              <article key={t.name} className="pg-card spon-offer">
                <h3>{t.name}</h3>
                <p className="spon-price">{t.price}</p>
                <ul id={`spon-perks-${i}`} className="comp-list">
                  {(all ? t.perks : t.perks.slice(0, 3)).map((p) => <li key={p}>{p}</li>)}
                </ul>
                {t.perks.length > 3 && (
                  <button type="button" className="btn spon-more" aria-expanded={all} aria-controls={`spon-perks-${i}`}
                    onClick={() => setOpen(all ? open.filter((n) => n !== t.name) : [...open, t.name])}>
                    {all ? 'Show fewer perks' : 'Show all perks'}<span className="sr-only"> for {t.name}</span>
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section aria-labelledby="spon-cta" className="pg-card spon-cta">
        <div>
          <h2 id="spon-cta">Sponsor us</h2>
          <p className="pg-text">Put your brand in front of the people building, competing and watching at Tekron 3.0.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/contact" className="btn btn-solid">Partner with Tekron 3.0</Link>
          <a className="btn" href={`mailto:${FEST.email}?subject=${encodeURIComponent('Sponsorship enquiry: Tekron 3.0')}`}>Email the team</a>
        </div>
      </section>
    </SubPageLayout>
  )
}
