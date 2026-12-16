const slides = [...document.querySelectorAll('main section')]
const links = [...document.querySelectorAll('.pages a')]
const back = document.querySelector('.back')
const next = document.querySelector('.next')
const dialog = document.querySelector('dialog')
const large = dialog.querySelector('img')
let current = -1

function update() {
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
  const i = atEnd
    ? slides.length - 1
    : slides.findLastIndex((s) => s.getBoundingClientRect().top <= window.innerHeight * 0.45)
  if (i < 0 || i === current) return
  current = i
  links.forEach((link, n) => {
    if (n === i) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
  if (i === 0) back.setAttribute('aria-disabled', 'true')
  else back.removeAttribute('aria-disabled')
  const before = links[Math.max(i - 1, 0)]
  const after = links[(i + 1) % slides.length]
  back.href = before.hash
  next.href = after.hash
  back.setAttribute('aria-label', 'Back to ' + before.textContent)
  const last = i === slides.length - 1
  next.textContent = last ? 'Start' : 'Next'
  next.setAttribute('aria-label', last ? 'Start of tour' : 'Next slide, ' + after.textContent)
}
window.addEventListener('scroll', update, { passive: true })
window.addEventListener('resize', update)
document.fonts.ready.then(update)
update()

document.addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || dialog.open) return
  if (e.key === 'ArrowRight') next.click()
  else if (e.key === 'ArrowLeft' && current > 0) back.click()
  else return
  e.preventDefault()
})

for (const link of document.querySelectorAll('.screen')) {
  link.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !dialog.showModal) return
    e.preventDefault()
    large.src = link.href
    large.alt = link.querySelector('img').alt
    large.toggleAttribute('data-mini', !!link.closest('.pair'))
    dialog.showModal()
    dialog.scrollTo(0, 0)
  })
}
dialog.querySelector('button').addEventListener('click', () => dialog.close())
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close()
})
