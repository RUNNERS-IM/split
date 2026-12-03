import { BrowserWindow } from 'electron'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import type { TestShotPass } from './runners/test-shots'
import { askToSaveLayout, removeLayout } from './layouts'
import { hideFeedback } from './overlay'
import { t } from './i18n'

const size = { width: 460, height: 345 }
const windowFor = (page: string) =>
  BrowserWindow.getAllWindows().find(
    (window) => !window.isDestroyed() && window.webContents.getURL().includes(`/${page}.html`)
  )

async function ready(page: string, selector: string) {
  for (let i = 0; i < 40; i++) {
    const window = windowFor(page)
    if (
      window &&
      (await window.webContents
        .executeJavaScript(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
        .catch(() => false))
    ) {
      return window
    }
    await pause(100)
  }
  throw new Error(`${page} 예시 창이 열리지 않았습니다`)
}

export async function splitTestVideos(pass: TestShotPass, notice: () => void) {
  const theme = process.env.RUNNERS_TEST_VIDEO_THEME
  if (theme && theme !== pass.theme) {
    return
  }
  const only = process.env.RUNNERS_TEST_VIDEO_SCENES?.split(',')
  for (const name of ['layouts', 'save', 'displays'] as const) {
    if (only && !only.includes(name)) {
      continue
    }
    const folder = process.env.RUNNERS_TEST_WALLPAPERS
    if (!folder) {
      pass.fail('video', name, '예시 배경 폴더 RUNNERS_TEST_WALLPAPERS가 필요합니다')
      continue
    }
    try {
      const background = await readFile(join(folder, `${name}-${pass.theme}.jpg`), 'base64')
      const backdrop = `url("data:image/jpeg;base64,${background}") center / cover`
      if (name === 'layouts') {
        const initialPanel = await ready('panel', 'button.chip')
        await new Promise<void>((resolve) => {
          initialPanel.webContents.once('did-finish-load', () => resolve())
          initialPanel.webContents.reload()
        })
        const panel = await ready('panel', 'button.chip')
        panel.setContentSize(size.width, size.height)
        const contents = panel.webContents
        const key = await contents.insertCSS(`
          html { background: ${backdrop} !important; }
          .panel { background: ${pass.theme === 'dark' ? '#27272b' : '#ffffff'}; width: 300px; margin: auto; zoom: 0.92; }
          ${pass.theme === 'dark' ? ".rm-item[aria-selected='true'] { background: #183a65; }" : ''}
          .chip[data-shot-hover] { background: var(--rm-hover); box-shadow: inset 0 0 0 2px #4b91ff; }
        `)
        try {
          await contents.executeJavaScript(`(() => {
            const selected = document.querySelector('button[aria-selected=true]')
            const group = selected?.closest('.rm-group') ?? document.querySelector('button.chip')?.closest('.rm-group')
            group?.scrollIntoView({block:'start'})
          })()`)
          await pass.video(panel, name, {
            durationMs: 4000,
            posterMs: 2950,
            async play(signal) {
              const tick = (ms: number) => pause(ms, undefined, { signal })
              try {
                for (const step of [0, 1, 2, 3, 0]) {
                  await contents.executeJavaScript(
                    `[...document.querySelectorAll('button.chip')].slice(0,4).forEach((chip, i) => chip.toggleAttribute('data-shot-hover', i === ${step}))`
                  )
                  await tick(730)
                }
              } catch (error) {
                if (!signal.aborted) throw error
              }
            }
          })
        } finally {
          await contents.removeInsertedCSS(key)
        }
      } else if (name === 'save') {
        const saved = askToSaveLayout(size)
        const window = await ready('layout', '.layout-fields input')
        const contents = window.webContents
        window.setContentSize(size.width, size.height)
        const keepOpen = (event: Electron.Event) => event.preventDefault()
        window.on('close', keepOpen)
        try {
          await contents.insertCSS(`
            html { background: ${backdrop} !important; }
            body { background: transparent !important; }
            .dialog.layout { margin: 24px auto; max-width: 350px; border-radius: 14px; background: var(--rw-window-bg); box-shadow: 0 12px 30px #0005; transition: opacity .16s ease; }
            .dialog.layout[data-shot-closed] { opacity: 0; }
            #test-shot-save { position:fixed; top:24px; left:20px; }
          `)
          await contents.executeJavaScript(`(() => {
            document.querySelector('.dialog.layout').dataset.shotClosed = ''
            const button = document.createElement('button')
            button.id = 'test-shot-save'
            button.className = 'rw-button'
            button.textContent = ${JSON.stringify(t('LayoutSave'))}
            button.onclick = () => {
              delete document.querySelector('.dialog.layout').dataset.shotClosed
              button.hidden = true
            }
            document.body.append(button)
          })()`)
          await pass.video(window, name, {
            durationMs: 3600,
            posterMs: 1900,
            async play(signal) {
              try {
                await pause(420, undefined, { signal })
                await contents.executeJavaScript(
                  "document.getElementById('test-shot-save').click()"
                )
                const field = await contents.executeJavaScript(`(() => {
                  const field = document.querySelector('.layout-fields input');
                  const name = field.value.replace(/\\d+$/, '1');
                  field.focus();
                  field.select();
                  return name;
                })()`)
                await pause(650, undefined, { signal })
                await contents.insertText(field)
                await pause(1400, undefined, { signal })
                await contents.executeJavaScript(
                  `document.querySelector('.layout button.default')?.click()`
                )
                const layout = await Promise.race([saved, pause(500, null, { signal })])
                if (!layout) throw new Error('예시 배치가 저장되지 않았습니다')
                removeLayout(layout.id)
                await contents.insertCSS(
                  '.dialog.layout { opacity: 0; transition: opacity .2s ease; }'
                )
              } catch (error) {
                if (!signal.aborted) throw error
              }
            }
          })
        } finally {
          window.removeListener('close', keepOpen)
          window.destroy()
        }
      } else {
        notice()
        const window = await ready('overlay', 'body')
        const contents = window.webContents
        await contents.insertCSS(`html { background: ${backdrop} !important; }`)
        window.setContentSize(size.width, size.height)
        await pass.video(window, name, {
          durationMs: 3400,
          posterMs: 1200,
          async play(signal) {
            try {
              await pause(500, undefined, { signal })
              notice()
              window.setContentSize(size.width, size.height)
            } catch (error) {
              if (!signal.aborted) throw error
            }
          }
        })
        hideFeedback()
      }
    } catch (error) {
      pass.fail('video', name, error instanceof Error ? error.message : String(error))
    }
  }
}
