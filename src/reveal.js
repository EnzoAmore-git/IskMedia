// Observe the content, leaving section rules and anchor positions in place.
export function revealSections(home) {
  if (!('IntersectionObserver' in window)) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const targets = home.querySelectorAll(
    '.section-top, #case-feature, .steps li, .publication, #faq h2, .questions details, .invite, .foot-grid, .foot-line, .about-row',
  )
  let nextLight = 0

  const observer = new IntersectionObserver(
    (entries) => {
      const now = performance.now()
      const rows = new Map()
      for (const { target, isIntersecting, boundingClientRect: rect } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        if (reduced.matches || rect.bottom < 0 || target.matches(':focus-within')) continue

        // Cards entering on the same row follow each other by a small interval.
        const row = Math.round(rect.top)
        const position = rows.get(row) ?? 0
        rows.set(row, position + 1)
        target.style.setProperty('--arrival-delay', position * 90 + 'ms')
        target.classList.add('arriving')

        if (target.matches('.steps li')) {
          // A step only joins the sequence after it has entered the viewport.
          const start = Math.max(now + 580, nextLight)
          target.style.setProperty('--light-delay', start - now + 'ms')
          target.classList.add('step-lit')
          nextLight = start + 1100
        }
      }
    },
    { rootMargin: '0px 0px 16px' },
  )

  for (const target of targets) observer.observe(target)

  // Remove completed or interrupted effects so restoring the home route won't replay them.
  function finish({ target, animationName }) {
    if (animationName === 'section-arrival') {
      target.classList.remove('arriving')
      target.style.removeProperty('--arrival-delay')
    }
    if (animationName === 'step-light') {
      target.classList.remove('step-lit')
      target.style.removeProperty('--light-delay')
    }
  }
  home.addEventListener('animationend', finish)
  home.addEventListener('animationcancel', finish)
}
