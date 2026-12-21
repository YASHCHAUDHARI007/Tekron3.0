import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CONTACTS, FEST } from '../data/festData'
import { LoadFrame } from '../ui/Loading'
import SubPageLayout from './SubPageLayout'
import '../styles/page-contact.css'

const DEPARTMENTS = ['General', 'Competitions', 'Sponsorship', 'Hospitality', 'Marketing & PR']
const FIELDS = ['name', 'email', 'message'] as const
type Errors = Partial<Record<(typeof FIELDS)[number], string>>

function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<'' | 'ok' | 'fail'>('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(text)
      setStatus('ok')
      timer.current = window.setTimeout(() => setStatus(''), 1600)
    } catch {
      setStatus('fail')
    }
  }
  return (
    <>
      <button type="button" className="btn contact-copy" aria-label={`Copy ${label}`} onClick={copy}>{status === 'ok' ? 'Copied ✓' : 'Copy'}</button>
      <span aria-live="polite" className={status === 'fail' ? 'contact-fail' : 'sr-only'}>
        {status === 'ok' ? `Copied ${label}` : status === 'fail' ? 'Copy failed. Select the text and copy it yourself.' : ''}
      </span>
    </>
  )
}

function TransmitForm() {
  const [errors, setErrors] = useState<Errors>({})
  const [sent, setSent] = useState(false)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const get = (k: string) => String(data.get(k) ?? '').trim()
    const [name, email, message, department] = ['name', 'email', 'message', 'department'].map(get)
    const next: Errors = {}
    if (!name) next.name = 'Enter your name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter an email address like name@example.com.'
    if (!message) next.message = 'Write your message.'
    setErrors(next)
    const bad = FIELDS.find((f) => next[f])
    setSent(!bad)
    if (bad) return void (form.elements.namedItem(bad) as HTMLElement).focus()
    // shortcut: no backend, so the visitor's mail app sends it; post to the Go server once it has an endpoint
    const subject = `[${department}] Tekron 3.0 enquiry from ${name}`
    window.location.href = `mailto:${FEST.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`${message}\n\nFrom: ${name} <${email}>`)}`
  }

  const field = (name: keyof Errors) => ({
    id: `c-${name}`, name, className: 'pg-input', required: true,
    'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `c-${name}-err` : undefined,
    onChange: () => { setSent(false); setErrors((x) => ({ ...x, [name]: undefined })) },
  })
  const error = (name: keyof Errors) => errors[name] && <p id={`c-${name}-err`} className="contact-fail">{errors[name]}</p>

  return (
    <form noValidate onSubmit={submit} className="contact-form">
      <div>
        <label className="pg-label" htmlFor="c-name">Name</label>
        <input {...field('name')} autoComplete="name" />
        {error('name')}
      </div>
      <div>
        <label className="pg-label" htmlFor="c-email">Email</label>
        <input {...field('email')} type="email" autoComplete="email" />
        {error('email')}
      </div>
      <div className="contact-wide">
        <label className="pg-label" htmlFor="c-dept">Department</label>
        <select id="c-dept" name="department" className="pg-input">
          {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>
      <div className="contact-wide">
        <label className="pg-label" htmlFor="c-message">Message</label>
        {/* capped: some mail apps cut off long mailto links */}
        <textarea {...field('message')} maxLength={1500} />
        {error('message')}
      </div>
      <div className="contact-wide">
        <button type="submit" className="btn btn-solid">Transmit message</button>
        <p role="status" className="pg-text mt-3">
          {sent && `Your email app should open with the message ready to send. If it doesn't, write to ${FEST.email}.`}
        </p>
      </div>
    </form>
  )
}

export default function Contact() {
  return (
    <SubPageLayout path="/contact" eyebrow="Comms channel" title="Contact"
      brief="Call or write to the organising team, send us a message, or find the campus.">
      <section aria-labelledby="general-h">
        <h2 id="general-h" className="pg-h2">General enquiries</h2>
        <div className="contact-general">
          <a href={`mailto:${FEST.email}`}>{FEST.email}</a>
          <CopyButton text={FEST.email} label="the general email address" />
        </div>
      </section>

      <section aria-labelledby="team-h">
        <h2 id="team-h" className="pg-h2">Organising team (Tekron 2.0)</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CONTACTS.map((c) => (
            <article key={c.department} className="pg-card contact-poc">
              <p className="pg-label">{c.department}</p>
              <h3>{c.name}</h3>
              <div className="contact-row">
                <a href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>
                <CopyButton text={c.phone} label={`${c.name}'s phone number`} />
              </div>
              <div className="contact-row">
                <a href={`mailto:${c.email}`}><span>{c.email.split('@')[0]}<wbr />@{c.email.split('@')[1]}</span></a>
                <CopyButton text={c.email} label={`${c.name}'s email address`} />
              </div>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="form-h">
        <h2 id="form-h" className="pg-h2">Send a message</h2>
        <TransmitForm />
      </section>

      <section aria-labelledby="campus-h">
        <h2 id="campus-h" className="pg-h2">Campus coordinates</h2>
        <div className="contact-campus">
          <div>
            <address>
              <strong>{FEST.venue.name}</strong>
              <span>{FEST.venue.campus}</span>
              <span>{FEST.venue.address}</span>
            </address>
            <a className="btn" href={FEST.venue.mapLink} target="_blank" rel="noreferrer">Open in Google Maps</a>
            <p className="pg-label mt-7">Follow Tekron</p>
            <div className="flex flex-wrap gap-3">
              {FEST.socials.map((s) => <a key={s.href} className="btn" href={s.href} target="_blank" rel="noreferrer">{s.label}</a>)}
            </div>
          </div>
          <div className="contact-map">
            <LoadFrame src={FEST.venue.mapEmbed} title={`Map showing ${FEST.venue.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
          </div>
        </div>
      </section>
    </SubPageLayout>
  )
}
