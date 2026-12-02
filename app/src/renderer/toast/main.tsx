import { createRoot } from 'react-dom/client'
import { RunnersToast } from '../runners-account/runners-toast'
import appIcon from '../runners-account/assets/runners-apps/split.png'
import appIconDark from '../runners-account/assets/runners-apps/split-dark.png'

const container = document.getElementById('root')!
const api = window.splitToast

void api.view().then((view) => {
  document.documentElement.lang = view.locale
  createRoot(container).render(
    <RunnersToast
      {...view}
      appIcon={appIcon}
      appIconDark={appIconDark}
      action={view.actionLabel ? { label: view.actionLabel, onPress: api.action } : undefined}
      onHover={api.hover}
      onClose={api.dismiss}
    />
  )
  new ResizeObserver(() =>
    api.measure(Math.ceil(container.getBoundingClientRect().height))
  ).observe(container)
})
