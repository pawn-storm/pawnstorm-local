import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import packageJson from '../package.json'
import App from './App'

// The real engine loads a Stockfish wasm worker, which needs a browser; the
// unit tests drive the UI with a scripted engine that speaks the same
// promise-based surface instead.
const { onStatusChange, dispose } = vi.hoisted(() => ({
  onStatusChange: vi.fn(),
  dispose: vi.fn(),
}))
vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>()
  return {
    ...actual,
    useEngine: () => ({
      ready: Promise.resolve(),
      bestMove: () => Promise.resolve('e2e4'),
      onStatusChange,
      dispose,
    }),
  }
})

/**
 * The engine publishes its status straight away, the way the real one
 * notifies a listener registered after loading has finished.
 */
function engineReady() {
  onStatusChange.mockImplementation((listener) => {
    listener('ready')
    return () => {}
  })
}

describe('App', () => {
  it('shows the title and a board in the starting position', () => {
    engineReady()
    const { container } = render(<App />)
    expect(
      screen.getByRole('heading', { name: 'Pawnstorm' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-square]')).toHaveLength(64)
    expect(container.querySelectorAll('[data-piece]')).toHaveLength(32)
  })

  it('shows the app version in the footer', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('app-version')).toHaveTextContent(
      `v${packageJson.version}`,
    )
  })

  it('shows the engine status in the footer, ready once the engine answers', () => {
    engineReady()
    render(<App />)
    expect(screen.getByTestId('engine-status')).toHaveTextContent(
      'Engine ready',
    )
  })
})
