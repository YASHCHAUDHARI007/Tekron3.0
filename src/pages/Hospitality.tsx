import { FEST, FOOD_STALLS, HOSPITALITY } from '../data/festData'
import { LoadImg } from '../ui/Loading'
import SubPageLayout from './SubPageLayout'
import '../styles/page-hospitality.css'

const { stays, travel, food, protocol, head } = HOSPITALITY
const tel = `tel:${head.phone.replace(/\s/g, '')}`

// Answers are assembled from the fest data only, so they cannot drift from the sections above.
const FAQ: [string, string][] = [
  ['Where can I stay near campus?', `${stays.map((s) => `${s.name} (${s.distance})`).join(', ')}. Booking and prices are with each property.`],
  ...travel.filter((t) => t.from.includes('Airport')).map((t): [string, string] => ['How do I get from Pune airport?', `${t.from} is ${t.distance} away, about ${t.time.replace('~', '')} by ${t.by}.`]),
  ['What should I carry?', protocol[0]],
  ['What do I do when I arrive?', protocol[1]],
  ['Where do I eat?', food.map((f) => `${f.name}: ${f.detail}`).join(' ')],
  ['Who do I contact about accommodation?', `${head.name}, ${head.role}, on ${head.phone} or ${head.email}.`],
]

export default function Hospitality() {
  return (
    <SubPageLayout path="/hospitality" eyebrow="Crew quarters" title="Hospitality"
      brief={`Where to stay, how to reach ${FEST.venue.name} and where to eat. Fest dates are ${FEST.dates}.`}>
      <section aria-labelledby="stay-h">
        <h2 id="stay-h" className="pg-h2">Stays near campus</h2>
        <p className="pg-muted mb-5 text-sm">These are independent stays near campus. Booking and prices are with each property.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {stays.map((s) => (
            <article key={s.name} className="pg-card hosp-stay">
              <h3>{s.name}</h3>
              <p>{s.address}</p>
              <span className="pg-badge">{s.distance}</span>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="travel-h">
        <h2 id="travel-h" className="pg-h2">Getting here</h2>
        <table className="hosp-travel">
          <thead><tr><th scope="col">From</th><th scope="col">Distance</th><th scope="col">Time</th><th scope="col">By</th></tr></thead>
          <tbody>
            {travel.map((t) => (
              <tr key={t.from}>
                <th scope="row">{t.from}</th>
                <td data-label="Distance">{t.distance}</td>
                <td data-label="Time">{t.time}</td>
                <td data-label="By">{t.by}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="food-h">
        <h2 id="food-h" className="pg-h2">Food</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {food.map((f) => (
            <article key={f.name} className="pg-card hosp-stay">
              <h3>{f.name}</h3>
              <p>{f.detail}</p>
            </article>
          ))}
        </div>
        <p className="pg-label mt-7">Food stalls at Tekron 2.0</p>
        <ul className="hosp-stalls">
          {FOOD_STALLS.map((s) => <li key={s.name}><LoadImg src={s.logo} alt={s.name} loading="lazy" /></li>)}
        </ul>
      </section>

      <section aria-labelledby="protocol-h">
        <h2 id="protocol-h" className="pg-h2">Arrival and check-in</h2>
        <ol className="hosp-steps">
          {protocol.map((p) => <li key={p}>{p}</li>)}
        </ol>
      </section>

      <section aria-labelledby="faq-h">
        <h2 id="faq-h" className="pg-h2">Questions</h2>
        <div className="grid gap-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="pg-card hosp-faq">
              <summary>{q}</summary>
              <p className="pg-text">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="head-h">
        <h2 id="head-h" className="pg-h2">Hospitality contact</h2>
        <div className="pg-card hosp-head">
          <div>
            <p className="pg-label">{head.role}</p>
            <h3>{head.name}</h3>
            <p className="pg-muted">{head.brief}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a className="btn btn-solid" href={tel}>Call {head.phone}</a>
            <a className="btn hosp-mail" href={`mailto:${head.email}`}>{head.email}</a>
          </div>
        </div>
      </section>
    </SubPageLayout>
  )
}
