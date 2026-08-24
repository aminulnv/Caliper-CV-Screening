import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { GoogleSignInButton } from '@/components/GoogleSignInButton'
import { assets } from '@/config/assets'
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
    document.title = 'Caliper — score CVs against the job'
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
            <a href="#how">How it works</a>
            <Link className="mk-nav__signin" to="/login">
              Sign in
            </Link>
          </nav>
        </div>
      </header>

      <main id="top">
        <div className="mk-wrap mk-hero">
          <div className="mk-reveal">
            <p className="mk-kicker">NEXT Ventures · internal hiring</p>
            <h1>Score CVs against the job, not a vibe.</h1>
            <p className="mk-hero__lede">
              Caliper reads the role you wrote, scores every CV against those criteria, and hands
              you a calibrated shortlist. Recruitee in. Human override throughout.
            </p>
            <div className="mk-hero__ctas">
              <GoogleSignInButton label="Sign in with Google" width="240" />
              <a className="mk-btn-ghost" href={CONTACT_MAIL}>
                Contact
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

        <section className="mk-wrap mk-kpis" id="product" aria-label="What Caliper measures">
          {[
            ['Criteria-backed scores', 'Must, nice, and flag — each score traces to the job you defined.'],
            ['Recruitee sync', 'Pull offers in, push a calibrated shortlist back. No second ATS.'],
            ['Talent sources', 'Suggest people from LinkedIn, job boards, and GitHub when the role is technical.'],
            ['Model choice', 'Claude or GPT for the run. Recruitee stays platform-managed.'],
          ].map(([title, copy], i) => (
            <article key={title} className="mk-kpi mk-reveal" style={{ animationDelay: `${i * 60}ms` }}>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </section>

        <section className="mk-wrap mk-section" id="how">
          <div className="mk-reveal">
            <h2>Jobs and CVs in. A shortlist you can defend.</h2>
            <p className="mk-section__intro">
              Caliper sits between your hiring stack and the model. Recruiters stay in the loop —
              agree, override, and dispose. Nothing ships on a vibe.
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
            <h2>Built for the run, not the demo.</h2>
            <p className="mk-section__intro">
              Six things recruiters actually do in Caliper — launch, calibrate, source, dispose,
              evidence, and audit.
            </p>
          </div>
          <div className="mk-bento">
            <article className="mk-card mk-reveal">
              <LineIcon path="M5 12h14M12 5v14" />
              <h3>Launch a run</h3>
              <p>
                Pick a job, attach CVs or pull from Recruitee, choose the model, and screen against
                the criteria on that role.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M4 7h16M4 12h10M4 17h7" />
              <h3>Calibrate criteria</h3>
              <p>
                Must-have, nice-to-have, and flags you edit before the run. The score only moves
                when the CV matches what you wrote.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M12 21a9 9 0 1 0-9-9M12 8v4l3 2" />
              <h3>Suggest talent</h3>
              <p>
                When the pipeline is thin, search LinkedIn, boards, and GitHub for people who fit
                the same criteria — then bring them in.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M4 6h6v12H4zM14 6h6v7h-6zM14 16h6v2h-6z" />
              <h3>Pipeline dispositions</h3>
              <p>
                Shortlist, hold, or reject with the same language Recruitee already uses. The board
                stays the source of truth.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              <h3>Open-source evidence</h3>
              <p>
                For technical roles, GitHub evidence sits next to the CV so a high score is not just
                a polished PDF.
              </p>
            </article>
            <article className="mk-card mk-reveal">
              <LineIcon path="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
              <h3>Audit trail</h3>
              <p>
                Who ran it, who agreed, who overrode. Activity is recorded so a shortlist can be
                explained later.
              </p>
            </article>
          </div>
        </section>

        <section className="mk-wrap mk-section">
          <div className="mk-reveal">
            <h2>Models and integrations, on your terms.</h2>
            <p className="mk-section__intro">
              Visual only here — you set Claude or GPT in Settings after you sign in. Recruitee is
              already wired for the workspace.
            </p>
          </div>
          <div className="mk-models">
            <div className="mk-model mk-reveal">
              <div>
                <strong>Claude</strong>
                <span>Anthropic · run scoring</span>
              </div>
              <span className="mk-status">Connected</span>
            </div>
            <div className="mk-model mk-reveal">
              <div>
                <strong>GPT</strong>
                <span>OpenAI · optional</span>
              </div>
              <span className="mk-status mk-status--off">Unset</span>
            </div>
            <div className="mk-model mk-reveal">
              <div>
                <strong>Recruitee</strong>
                <span>Platform-managed ATS</span>
              </div>
              <span className="mk-status">Connected</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mk-wrap mk-foot">
        <p>Caliper is an internal tool for NEXT Ventures. Authorized members only.</p>
        <p>
          <Link to="/login">Sign in</Link>
          {' · '}
          <a href={CONTACT_MAIL}>Contact</a>
        </p>
      </footer>
    </div>
  )
}
