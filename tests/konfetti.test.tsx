import { expect, mock, test } from 'claude-code/testing'

const GLYPH = /[*•✦▪◆~+°✧♦✸]/
const NYAN = /\^ \.\^/

const band = (surface: 'terminal' | 'desktop') => ({
  plugin: 'konfetti',
  surface,
  component: 'AbovePrompt' as const,
  props: {
    hasSurvey: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 60,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
})

test('a prompt fires confetti and nyan cat, then clears', async ($, on) => {
  const clock = mock.clock(on)
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(band(surface))
    expect(await ui.find({ type: 'Text', text: GLYPH })).toBeUndefined()

    await $.prompt.submit({ text: 'hello' })
    await clock.advance(400)
    expect(await ui.find({ type: 'Text', text: GLYPH })).toBeDefined()

    await clock.advance(1100)
    expect(await ui.find({ type: 'Text', text: NYAN })).toBeDefined()

    await clock.advance(6000)
    expect(await ui.find({ type: 'Text', text: GLYPH })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: NYAN })).toBeUndefined()
    await ui.unmount()
  }
})
