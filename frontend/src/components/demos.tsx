import { useState, type CSSProperties, type ReactNode } from 'react'

/**
 * The work concepts' small interfaces, keyed by concept slug, plus two made for service pages only. They respond to clicks on Work and the service
 * pages; the home cards show the same ones switched off (ProjectVisual). Everything in them is made up.
 */

const Toast = ({ value, label }: { value: string; label: string }) => (
  <div className="mock-toast">
    <b>{value}</b>
    <small>{label}</small>
  </div>
)

const pad = (n: number) => String(n).padStart(2, '0')

const stages = ['Planned', 'In progress', 'Review', 'Done']
const stageProgress = ['18%', '64%', '88%', '100%']

function Operations() {
  const [tasks, setTasks] = useState([1, 2, 0])
  const count = (stage: number) => tasks.filter((t) => t === stage).length
  return (
    <>
      <div className="mini-app">
        <aside>
          L<span>Overview</span>
          <span>Projects</span>
          <span>Team</span>
        </aside>
        <div className="mini-main">
          <small>WORKSPACE / OVERVIEW</small>
          <h4>A little more clarity.</h4>
          <div className="mini-stats">
            <div>{pad(12 - count(3))}<small>Active projects</small></div>
            <div>{pad(7 + count(1))}<small>In progress</small></div>
            <div>{pad(3 + count(2))}<small>Ready for review</small></div>
          </div>
          {['Website experience', 'Customer portal', 'Workflow automation'].map((name, i) => (
            <button
              key={name}
              type="button"
              className="mini-row"
              style={{ '--p': stageProgress[tasks[i]] } as CSSProperties}
              onClick={() => setTasks((now) => now.map((t, j) => (j === i ? (t + 1) % stages.length : t)))}
            >
              <span>{name}</span>
              <b>{stages[tasks[i]]}</b>
            </button>
          ))}
        </div>
      </div>
      <Toast value={`+${3 + count(3)}`} label="Tasks done today" />
    </>
  )
}

const lessons = [
  ['Introduction to design', 'Lesson resources · 25 min'],
  ['Build your first prototype', 'Practical workshop · 40 min'],
]

function Learning() {
  const [done, setDone] = useState([false, false])
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">learn / <span>My classroom</span></div>
        <small>YOUR NEXT CHAPTER</small>
        <h4>Make room<br />for discovery.</h4>
        {lessons.map(([name, detail], i) => (
          <button key={name} type="button" className="lesson" aria-pressed={done[i]} onClick={() => setDone((now) => now.map((d, j) => (j === i ? !d : d)))}>
            <span>{pad(i + 1)}</span>
            <span className="lesson-name">{name}<small>{done[i] ? 'Completed' : detail}</small></span>
            <b aria-hidden="true">{done[i] ? '✓' : '↗'}</b>
          </button>
        ))}
      </div>
      <Toast value={`${62 + 19 * done.filter(Boolean).length}%`} label="Course complete" />
    </>
  )
}

const materials = ['Stone', 'Blue', 'Carbon']

function Commerce() {
  const [picked, setPicked] = useState(0)
  const [basket, setBasket] = useState(1)
  return (
    <>
      <div className="commerce-app">
        <div className="mini-nav">OBJECT / <span>Collection 01</span></div>
        <h4>Everyday.<br />Considered.</h4>
        <div className="catalogue">
          {materials.map((name, i) => (
            <button key={name} type="button" aria-pressed={picked === i} onClick={() => setPicked(i)}>
              <span className={`sample-swatch swatch${i + 1}`}></span>
              <small>{name.toUpperCase()} / {pad(i + 1)}</small>
            </button>
          ))}
        </div>
        <button type="button" className="shop-line" onClick={() => setBasket((n) => (n % 9) + 1)}>
          Add {materials[picked]} to basket <span aria-hidden="true">+</span>
        </button>
      </div>
      <Toast value={String(basket)} label="In your basket" />
    </>
  )
}

const days = ['Mon 12', 'Tue 13', 'Wed 14', 'Thu 15']
const times = ['09:00', '09:30', '10:15', '11:00', '14:30', '15:15']
/** Times already taken on each day, as positions in `times`. */
const taken = [[0, 2], [1, 4], [0, 3, 5], [2]]

function Booking() {
  const [day, setDay] = useState(1)
  const [time, setTime] = useState(2)
  const [booked, setBooked] = useState(false)
  const pickDay = (d: number) => {
    setDay(d)
    setBooked(false)
    if (taken[d].includes(time)) setTime(times.findIndex((_, t) => !taken[d].includes(t)))
  }
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">BOOK / <span>Clinic visit</span></div>
        <h4>Pick a time<br />that suits you.</h4>
        <div className="slot-days">
          {days.map((name, d) => (
            <button key={name} type="button" className={d === day ? 'is-on' : undefined} aria-pressed={d === day} onClick={() => pickDay(d)}>
              {name}
            </button>
          ))}
        </div>
        <div className="slot-grid">
          {times.map((name, t) => (
            <button
              key={name}
              type="button"
              disabled={taken[day].includes(t)}
              className={taken[day].includes(t) ? 'is-off' : t === time ? 'is-on' : undefined}
              aria-pressed={t === time}
              onClick={() => (setTime(t), setBooked(false))}
            >
              {name}
            </button>
          ))}
        </div>
        <button type="button" className="shop-line" onClick={() => setBooked(!booked)}>
          {booked ? 'Booked:' : 'Confirm'} {days[day]} · {times[time]} <span aria-hidden="true">{booked ? '✓' : '↗'}</span>
        </button>
      </div>
      <Toast value="✓" label={booked ? 'See you then' : 'Slot held for you'} />
    </>
  )
}

const jobs = ['Boiler service', 'Kitchen survey', 'Bathroom refit']
const headings: ReactNode[] = [
  <>Next stop:<br />12 Park Road.</>,
  <>Next stop:<br />5 Mill Lane.</>,
  <>Last job<br />of the day.</>,
  <>All done<br />for today.</>,
]

function Field() {
  const [current, setCurrent] = useState(0)
  const finished = current === jobs.length
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">TODAY / <span>{jobs.length} jobs</span></div>
        <h4>{headings[current]}</h4>
        {jobs.map((name, i) => (
          <div key={name} className={i < current ? 'mini-row is-done' : 'mini-row'}>
            <span>{name}</span>
            <b>{i < current ? 'Signed off' : i === current ? 'On site' : i === current + 1 ? 'Next' : '14:00'}</b>
          </div>
        ))}
        <button type="button" className="shop-line" onClick={() => setCurrent(finished ? 0 : current + 1)}>
          {finished ? 'Start the day again' : 'Add photos and sign off'} <span aria-hidden="true">{finished ? '↺' : '↗'}</span>
        </button>
      </div>
      <Toast value={`${current}/${jobs.length}`} label="Jobs signed off" />
    </>
  )
}

const questions = [
  ['Totals', 'Pull the totals from this week’s supplier invoices.', 'Done: 6 invoices read. One total does not match its order, so I have flagged it for you.'],
  ['Mismatch', 'Which invoice does not match?', 'The one from the print supplier. It lists 120 units, but the order was for 100.'],
  ['Due dates', 'What needs paying first?', 'Two invoices are due on Friday. The other four can wait until the end of the month.'],
]

function Assistant() {
  const [asked, setAsked] = useState(0)
  const [sent, setSent] = useState(false)
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">ASSISTANT / <span>Invoices</span></div>
        <div className="chat-log" aria-live="polite">
          <p key={`q${asked}`} className="chat-q">{questions[asked][1]}</p>
          <p key={`a${asked}`} className="chat-a">{questions[asked][2]}</p>
        </div>
        <div className="slot-grid">
          {questions.map(([label], i) => (
            <button key={label} type="button" className={i === asked ? 'is-on' : undefined} aria-pressed={i === asked} onClick={() => setAsked(i)}>
              {label}
            </button>
          ))}
        </div>
        <div className="mini-stats">
          <div>6<small>Invoices read</small></div>
          <div>£4.2k<small>Total</small></div>
          <div>{sent ? '0' : '1'}<small>To check</small></div>
        </div>
        <button type="button" className="shop-line" onClick={() => setSent(!sent)}>
          {sent ? 'Sent to accounts' : 'Send to accounts for approval'} <span aria-hidden="true">{sent ? '✓' : '↗'}</span>
        </button>
      </div>
      <Toast value={sent ? '✓' : '1'} label={sent ? 'Waiting for approval' : 'Mismatch flagged'} />
    </>
  )
}

const proto = ['Sketch', 'Design', 'Test']

function Prototype() {
  const [stage, setStage] = useState(0)
  const [found, setFound] = useState(false)
  const note = ['Boxes first: is everything in the right place?', 'The same layout, now with colour, type and real words.', found ? 'Found it. One more thing we know works.' : 'Your turn: book the table for two.'][stage]
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">DESIGN / <span>Booking screen</span></div>
        <h4>From sketch<br />to screen.</h4>
        <div className="slot-grid">
          {proto.map((name, i) => (
            <button key={name} type="button" className={i === stage ? 'is-on' : undefined} aria-pressed={i === stage} onClick={() => (setStage(i), setFound(false))}>
              {name}
            </button>
          ))}
        </div>
        <div className={stage ? 'proto-screen' : 'proto-screen is-sketch'}>
          <span className="proto-image" aria-hidden="true" />
          <div>
            <b>Table for two</b>
            <small>Friday, 19:30</small>
            <button type="button" disabled={stage !== 2} onClick={() => setFound(true)}>{found ? 'Booked ✓' : 'Book now'}</button>
          </div>
        </div>
        <p className="demo-note" aria-live="polite">{note}</p>
      </div>
      <Toast value={found ? '✓' : `${stage + 1}/3`} label={found ? 'Task completed' : 'Stages to a screen'} />
    </>
  )
}

/** A release that goes wrong and is put right. Each click moves to the next moment. */
const moments = [
  { title: <>All calm.<br />Update ready.</>, payments: 'Online', action: 'Release version 2.4', value: '2.3', label: 'Version live' },
  { title: <>Alert: payments<br />are slow.</>, payments: 'Slow', action: 'Go back to version 2.3', value: '2.4', label: 'Needs attention' },
  { title: <>Back to normal,<br />in one click.</>, payments: 'Online', action: 'Fix it and release again', value: '2.3', label: 'Safe again' },
  { title: <>Fixed, live<br />and steady.</>, payments: 'Online', action: 'Start again', value: '2.4', label: 'Version live' },
]

function Release() {
  const [at, setAt] = useState(0)
  const now = moments[at]
  return (
    <>
      <div className="learning-app">
        <div className="mini-nav">MONITOR / <span>Live systems</span></div>
        <h4 aria-live="polite">{now.title}</h4>
        {[['Website', 'Online'], ['Payments', now.payments], ['CRM sync', 'Online']].map(([name, status]) => (
          <div key={name} className={status === 'Slow' ? 'mini-row is-alert' : 'mini-row'}>
            <span>{name}</span>
            <b>{status}</b>
          </div>
        ))}
        <button type="button" className="shop-line" onClick={() => setAt((at + 1) % moments.length)}>
          {now.action} <span aria-hidden="true">{at === 1 || at === 3 ? '↺' : '↗'}</span>
        </button>
      </div>
      <Toast value={now.value} label={now.label} />
    </>
  )
}

/** Each demo, and what to try in it. */
export const demos: Record<string, { Demo: () => ReactNode; hint: string }> = {
  operations: { Demo: Operations, hint: 'Click a task to move it along.' },
  learning: { Demo: Learning, hint: 'Finish a lesson and watch the progress.' },
  commerce: { Demo: Commerce, hint: 'Pick a material and add it to the basket.' },
  booking: { Demo: Booking, hint: 'Choose a day and a time, then confirm.' },
  field: { Demo: Field, hint: 'Sign off the jobs one by one.' },
  assistant: { Demo: Assistant, hint: 'Ask the assistant something else.' },
  prototype: { Demo: Prototype, hint: 'Take the screen from sketch to test.' },
  release: { Demo: Release, hint: 'Release the update and see what happens.' },
}
