import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { GoogleSignInButton } from '@/components/GoogleSignInButton'
import { assets } from '@/config/assets'
import { BRAND, CTA, KICKER, UVP } from '@/config/copy'
import './marketing-landing.css'

const CONTACT_MAIL = 'mailto:aleza.sharmin@nextventures.io?subject=Caliper'

function LineIcon({ path }: { path: string }) {
  return (
    <svg className="mk-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d={path}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function useScrollReveal() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll('.mk-reveal'))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      nodes.forEach((node) => node.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -6% 0px' },
    )

    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])
}

export default function MarketingLanding() {
  useScrollReveal()

  useEffect(() => {
    const previous = document.title
    document.title = UVP.documentTitle
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="mk">
      <header className="mk-nav">
        <div className="mk-wrap mk-nav__inner">
          <a className="mk-brand" href="#top">
            <img src={assets.logoUrl} alt="" />
            Caliper
          </a>
          <nav className="mk-nav__links" aria-label="Page">
            <a href="#product">Product</a>
            <a href="#how">How It Works</a>
            <Link className="mk-nav__signin" to="/login">
              {CTA.signIn}
            </Link>
          </nav>
        </div>
      </header>

      <main id="top">
        <div className="mk-wrap mk-hero">
          <div className="mk-reveal">
            <p className="mk-kicker">{KICKER}</p>
            <h1>{UVP.hero}</h1>
            <p className="mk-hero__lede">
              {UVP.oneLine} Recruitee In. Human Override Throughout.
            </p>
            <div className="mk-hero__ctas">
              <GoogleSignInButton width="240" />
              <a className="mk-btn-ghost" href={CONTACT_MAIL}>
                {CTA.contact}
              </a>
            </div>
          </div>

          <div className="mk-chrome mk-reveal" aria-hidden>
            <div className="mk-chrome__bar">
              <span className="mk-chrome__dot" />
              <span className="mk-chrome__dot" />
              <span className="mk-chrome__dot" />
              <div className="mk-chrome__url">caliper.nextventures.io/jobs</div>
            </div>
            <div className="mk-chrome__body">
              <div className="mk-mock-kpis">
                <div className="mk-mock-kpi">
                  <span>Must-have</span>
                  <strong>8 / 8</strong>
                </div>
                <div className="mk-mock-kpi">
                  <span>Shortlist</span>
                  <strong>12</strong>
                </div>
                <div className="mk-mock-kpi">
                  <span>Model</span>
                  <strong>Claude</strong>
                </div>
              </div>
              <table className="mk-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Score</th>
                    <th>Fit</th>
                    <th>Disposition</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Amina Rahman</td>
                    <td className="mk-score">92</td>
                    <td>
                      <div className="mk-bar">
                        <i style={{ width: '92%' }} />
                      </div>
                    </td>
                    <td>
                      <span className="mk-pill">Shortlist</span>
                    </td>
                  </tr>
                  <tr>
                    <td>Leo Park</td>
                    <td className="mk-score">81</td>
                    <td>
                      <div className="mk-bar">
                        <i style={{ width: '81%' }} />
                      </div>
                    </td>
                    <td>
                      <span className="mk-pill">Shortlist</span>
                    </td>
                  </tr>
                  <tr>
                    <td>Priya Nair</td>
                    <td className="mk-score">74</td>
                    <td>
                      <div className="mk-bar">
                        <i style={{ width: '74%' }} />
                      </div>
                    </td>
                    <td>
                      <span className="mk-pill mk-pill--wait">Review</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <section className="mk-wrap mk-kpis" id="product" aria-label="What Caliper Measures">
          {[
            ['Criteria-Backed Scores', 'Must, Nice, and Flag: Each Score Traces to the Job You Defined.'],
            ['Recruitee Sync', 'Pull Offers In, Push a Calibrated Shortlist Back. No Second ATS.'],
            ['Talent Sources', 'Suggest People from LinkedIn, Job Boards, and GitHub When the Role Is Technical.'],
            ['Model Choice', 'Claude or GPT for the Screening. Recruitee Stays Platform-Managed.'],
          ].map(([title, copy], i) => (
            <article key={title} className="mk-kpi mk-reveal" style={{ animationDelay: `${i * 60}ms` }}>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </section>

        <section className="mk-wrap mk-section" id="how">
          <div className="mk-reveal">
            <h2>Jobs and CVs In. A Shortlist You Can Defend.</h2>
            <p className="mk-section__intro">
              Caliper Sits Between Your Hiring Stack and the Model. Recruiters Stay in the Loop:
              Agree, Override, and Dispose. Nothing Ships on a Vibe.
            </p>
          </div>
          <div className="mk-diagram mk-reveal">
            <div className="mk-diagram__status">
              <i />
              Connected
            </div>
            <div className="mk-diagram__grid">
              <div className="mk-node-col">
                <div className="mk-node">Jobs · CVs</div>
                <div className="mk-node">Criteria</div>
              </div>
              <div className="mk-wire" aria-hidden>
                <span />
              </div>
              <div className="mk-hub">Caliper</div>
              <div className="mk-wire" aria-hidden>
                <span />
              </div>
              <div className="mk-node-col">
                <div className="mk-node">Recruitee</div>
                <div className="mk-node">Google</div>
                <div className="mk-node">Exa · GitHub</div>
                <div className="mk-node">Claude · GPT</div>
              </div>
            </div>
          </div>
        </section>

        <section className="mk-wrap mk-section">
          <div className="mk-reveal">
            <h2>Built for the Screening, Not the Demo.</h2>
            <p className="mk-section__intro">
              Six Things Recruiters Actually Do in Caliper: Launch, Calibrate, Source, Dispose,
              Evidence, and Audit.
            </p>
          </div>
          <div className="mk-bento">
            <article className="mk-card mk-reveal">
              <LineIcon path="M5 12h14M12 5v14" />
              <h3>Launch a Screening</h3>
              <p>
                Pick a Job, Attach CVs or Pull from Recruitee, Choose the Model, and Screen Against
                the Criteria on That Role.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M4 7h16M4 12h10M4 17h7" />
              <h3>Calibrate Criteria</h3>
              <p>
                Must-Have, Nice-to-Have, and Flags You Edit Before the Screening. The Score Only Moves
                When the CV Matches What You Wrote.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M12 21a9 9 0 1 0-9-9M12 8v4l3 2" />
              <h3>Suggest Talent</h3>
              <p>
                When the Pipeline Is Thin, Search LinkedIn, Boards, and GitHub for People Who Fit
                the Same Criteria, Then Bring Them In.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M4 6h6v12H4zM14 6h6v7h-6zM14 16h6v2h-6z" />
              <h3>Pipeline Decisions</h3>
              <p>
                Shortlist, Hold, or Reject with the Same Language Recruitee Already Uses. The Board
                Stays the Source of Truth.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              <h3>Open-Source Evidence</h3>
              <p>
                For Technical Roles, GitHub Evidence Sits Next to the CV So a High Score Is Not Just
                a Polished PDF.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
              <h3>Audit Trail</h3>
              <p>
                Who Screened, Who Agreed, Who Overrode. Activity Is Recorded So a Shortlist Can Be
                Explained Later.
              </p>
            </article>
          </div>
        </section>

        <section className="mk-wrap mk-section">
          <div className="mk-reveal">
            <h2>Models and Integrations, on Your Terms.</h2>
            <p className="mk-section__intro">
              Visual Only Here: You Set Claude or GPT in Settings After You Sign In. Recruitee Is
              Already Wired for the Workspace.
            </p>
          </div>
          <div className="mk-models">
            <div className="mk-model mk-reveal">
              <div>
                <strong>Claude</strong>
                <span>Anthropic · Run Scoring</span>
              </div>
              <span className="mk-status">Connected</span>
            </div>
            <div className="mk-model mk-reveal">
              <div>
                <strong>GPT</strong>
                <span>OpenAI · Optional</span>
              </div>
              <span className="mk-status mk-status--off">Unset</span>
            </div>
            <div className="mk-model mk-reveal">
              <div>
                <strong>Recruitee</strong>
                <span>Platform-Managed ATS</span>
              </div>
              <span className="mk-status">Connected</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mk-wrap mk-foot">
        <p>{BRAND.name} Is an Internal Tool for NEXT Ventures. Authorized Members Only.</p>
        <p>
          <Link to="/login">{CTA.signIn}</Link>
          {' · '}
          <a href={CONTACT_MAIL}>Contact</a>
        </p>
      </footer>
    </div>
  )
}
