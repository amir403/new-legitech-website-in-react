import { Check, Plus } from 'lucide-react'
import { useState, type PointerEvent } from 'react'

/** The small things to try in the cards on About (four habits) and Industries (three steps). Each one acts out its card. */

/** 01: the lens shows the questions behind a brief. Drifts by itself until a pointer takes it. Decorative. */
function Lens() {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`)
    e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`)
    e.currentTarget.classList.add('is-held')
  }
  return (
    <div className="habit-visual habit-lens" aria-hidden="true" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.currentTarget.classList.remove('is-held')}>
      <p>“We need a new website.”</p>
      <div>
        <ul>
          <li>Who is it for?</li>
          <li>Why now?</li>
          <li>What gets in their way?</li>
          <li>What must it do first?</li>
        </ul>
      </div>
    </div>
  )
}

const plans = ['Launch sooner, with the essentials.', 'A balanced first release.', 'Launch later, with more built in.']

/** 02: a trade-off made visible. */
function TradeOff() {
  const [value, setValue] = useState(0)
  return (
    <div className="habit-visual habit-tradeoff">
      <dl aria-hidden="true">
        {['Time to launch', 'Features on day one'].map((label) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd style={{ transform: `scaleX(${0.3 + value * 0.35})` }} />
          </div>
        ))}
      </dl>
      <input type="range" min={0} max={2} value={value} onChange={(e) => setValue(Number(e.target.value))} aria-label="Launch sooner, or build more first" aria-valuetext={plans[value]} />
      <p>{plans[value]}</p>
    </div>
  )
}

const people = [
  ['Design', 'How should it feel?'],
  ['Engineering', 'What will it run on?'],
  ['Your team', 'What do users need?'],
] as const

/** 03: bring everyone into the conversation. */
function Conversation() {
  const [joined, setJoined] = useState<string[]>(['Design'])
  return (
    <div className="habit-visual habit-people">
      {people.map(([name, says]) => {
        const on = joined.includes(name)
        return (
          <button key={name} type="button" aria-pressed={on} onClick={() => setJoined((now) => (on ? now.filter((n) => n !== name) : [...now, name]))}>
            <b>{name}</b>
            {on ? <em>{says}</em> : <Plus aria-hidden="true" size={16} strokeWidth={2.5} />}
          </button>
        )
      })}
    </div>
  )
}

const versions = ['Version 1: first prototype', 'Version 2: clearer next step', 'Version 3: easier to read']

/** 04: each round of feedback improves the little screen. */
function Versions() {
  const [version, setVersion] = useState(0)
  return (
    <div className="habit-visual habit-versions">
      <div className={`habit-screen is-v${version + 1}`} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p role="status">{versions[version]}</p>
      <button type="button" onClick={() => setVersion((version + 1) % versions.length)}>
        {version < versions.length - 1 ? 'Add feedback' : 'Start again'}
      </button>
    </div>
  )
}

export const habitVisuals = [Lens, TradeOff, Conversation, Versions]

const voices = [
  ['Front desk', '“I type the same details three times.”'],
  ['Manager', '“I cannot see where jobs get stuck.”'],
  ['Customer', '“I never know when you will call back.”'],
] as const

/** Industries 1: hear from each person who does the work. */
function Voices() {
  const [who, setWho] = useState(0)
  return (
    <div className="habit-visual habit-voices">
      <p key={who} role="status">
        {voices[who][1]}
      </p>
      <div>
        {voices.map(([name], i) => (
          <button key={name} type="button" aria-pressed={i === who} onClick={() => setWho(i)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

const tools = ['Spreadsheets', 'Email', 'Accounts']

/** Industries 2: join up the tools a team already uses. */
function Tools() {
  const [linked, setLinked] = useState<string[]>(['Email'])
  return (
    <div className="habit-visual habit-tools">
      <div>
        {tools.map((name) => {
          const on = linked.includes(name)
          return (
            <button key={name} type="button" aria-pressed={on} onClick={() => setLinked((now) => (on ? now.filter((n) => n !== name) : [...now, name]))}>
              {name}
            </button>
          )
        })}
      </div>
      <p role="status" className={linked.length === tools.length ? 'is-complete' : undefined}>
        <b>
          {linked.length}/{tools.length}
        </b>
        {linked.length === tools.length ? 'One system' : 'connected'}
      </p>
    </div>
  )
}

const labels = [
  ['Submit form', 'Submit what? We would reword this one.'],
  ['Book a visit', 'Clear. People know what happens next.'],
] as const

/** Industries 3: be the test user. */
function UserTest() {
  const [choice, setChoice] = useState<number | null>(null)
  return (
    <div className="habit-visual habit-test">
      <p>Which button would you trust?</p>
      <div>
        {labels.map(([name], i) => (
          <button key={name} type="button" aria-pressed={choice === i} onClick={() => setChoice(i)}>
            {name}
            {choice === i && i === 1 && <Check aria-hidden="true" size={16} strokeWidth={2.5} />}
          </button>
        ))}
      </div>
      <p role="status">{choice === null ? 'You are the test user.' : labels[choice][1]}</p>
    </div>
  )
}

export const sectorVisuals = [Voices, Tools, UserTest]
