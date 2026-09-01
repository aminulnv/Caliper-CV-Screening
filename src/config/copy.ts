/** Shared product copy. Keep UVP and primary CTAs identical across surfaces. */

/** Shown when a table or detail field has no value. */
export const EMPTY_DISPLAY = '-' as const

export const BRAND = {
  name: 'Caliper',
  subtitle: 'CV Screening',
} as const

export const UVP = {
  hero: 'Score CVs Against the Job, Not a Vibe',
  eyebrow: 'Score CVs Against the Job You Wrote',
  oneLine:
    'Caliper Scores Every CV Against the Criteria You Defined, Then Hands You a Shortlist You Can Defend.',
  documentTitle: 'Caliper | Score CVs Against the Job',
} as const

export const CTA = {
  signInWithGoogle: 'Sign In with Google',
  signingIn: 'Signing In…',
  signIn: 'Sign In',
  signOut: 'Sign Out',
  runScreening: 'Run Screening',
  runNow: 'Run Now',
  suggestTalent: 'Suggest Talent',
  newJob: 'New Job',
  createJobAndAddCriteria: 'Create Job and Add Criteria',
  saveCriteriaAndModel: 'Save Criteria and Model',
  generateFromJobDescription: 'Generate from Job Description',
  exportCsv: 'Export CSV',
  screenAgain: 'Screen Again',
  viewJob: 'View Job',
  pushToRecruiteeAnyway: 'Push to Recruitee Anyway',
  addAnyway: 'Add Anyway',
  openJobs: 'Open Jobs',
  tryAgain: 'Try Again',
  backToProductOverview: 'Back to Product Overview',
  contact: 'Contact',
} as const

export const NAV = {
  jobs: 'Jobs',
  talentSearch: 'Talent Search',
  processedCvs: 'Processed CVs',
  activity: 'Activity',
  usage: 'Usage',
  settings: 'Settings',
  profile: 'Profile',
} as const

export const JOB_TABS = {
  overview: 'Overview',
  criteria: 'Criteria',
  screenings: 'Screenings',
  applicants: 'Applicants',
  suggestedTalent: 'Suggested Talent',
  activity: 'Activity',
} as const

export const KICKER = 'NEXT Ventures · Internal Hiring' as const

export const ACCESS = {
  title: 'Access Not Granted',
  subtitle: UVP.eyebrow,
  message: 'This Google Account Is Not on the Caliper Invite List. Ask an Admin to Add You.',
} as const
