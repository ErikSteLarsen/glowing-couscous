const form = document.querySelector('form')
const site = document.querySelector('#site')
const error = document.querySelector('#error')
const submit = document.querySelector('button[type="submit"]')
const quickOption = document.querySelector('.quick-option')

const unreachable = document.querySelector('#unreachable')
const unsaved = document.querySelector('#unsaved')
const retry = document.querySelector('#retry')
const retryStatus = document.querySelector('#retry-status')

function showForm() {
  form.hidden = false
  site.focus()
}

window.tempobuilderSetup.getSetup().then((setup) => {
  if (!site.value) site.value = setup.site
  quickOption.hidden = !setup.offerLocalhost
  if (!setup.unreachable) {
    showForm()
    return
  }
  const { origin, unsaved: rides } = setup.unreachable
  document.querySelector('#host').textContent = new URL(origin).host
  unsaved.hidden = rides === 0
  unsaved.textContent = rides === 1
    ? 'Your unsaved ride is kept on this computer.'
    : `Your ${rides} unsaved rides are kept on this computer.`
  unreachable.hidden = false
  retry.focus()
}).catch(showForm)

document.querySelector('#other-site').addEventListener('click', () => window.tempobuilderSetup.chooseSite())
retry.addEventListener('click', async () => {
  retry.disabled = true
  retryStatus.textContent = 'Trying again…'
  const answered = await window.tempobuilderSetup.reconnect().catch(() => false)
  retry.disabled = false
  retryStatus.textContent = answered ? '' : 'Still no answer.'
})

quickOption.addEventListener('click', () => {
  site.value = 'http://localhost:3000'
  error.textContent = ''
  site.focus()
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  submit.disabled = true
  quickOption.disabled = true
  error.textContent = ''
  try {
    await window.tempobuilderSetup.openSite(site.value)
  } catch {
    error.textContent = 'Enter a valid TempoBuilder site URL or try again.'
  } finally {
    submit.disabled = false
    quickOption.disabled = false
  }
})
