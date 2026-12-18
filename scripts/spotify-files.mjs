// Explicit list shared by the app installer and public review bundle.
// Never recursively copy a directory that may contain completed application materials.
export const reviewDocs = [
  'README.md',
  'APPLICANT.md',
  'APPLICATION.md',
  'PERMISSIONS.md',
  'POLICY-REVIEW.md',
  'REVIEW.md',
  'ACTIVATION.md',
  'evidence/01-home.png',
  'evidence/02-methods.png',
  'evidence/03-permissions.png',
  'evidence/04-preview.png',
  'evidence/05-confirm.png',
  'evidence/06-result.png',
  'evidence/07-schedule.png',
  'evidence/08-phone.png',
  'evidence/demo.webm',
].map((name) => 'docs/spotify/' + name)
export const sharedDocs = [
  'README.md',
  'LICENSE',
  'CHANGELOG.md',
  'SECURITY.md',
  'TERMS.md',
  'PRIVACY.md',
  'docs/LOCAL.md',
  'docs/GUIDE.md',
  'docs/ARCHITECTURE.md',
  'docs/TESTING.md',
]
