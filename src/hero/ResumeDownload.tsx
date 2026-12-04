/** The resume file, served from public/. */
export const RESUME_URL = `${import.meta.env.BASE_URL}resume.pdf`
export const RESUME_NAME = 'Rishit_Bhansali_Resume.pdf'

/** Start the download (called from the bottle's click, inside the click handler). */
export function downloadResume() {
  const a = document.createElement('a')
  a.href = RESUME_URL
  a.download = RESUME_NAME
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
