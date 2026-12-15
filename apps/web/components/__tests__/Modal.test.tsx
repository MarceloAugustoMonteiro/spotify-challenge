import { useState } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Modal from '../Modal'
import styles from '../Modal.module.css'

const MOCK_TITLE = 'Test Title'
const MOCK_MESSAGE = 'Test message content'

describe('Modal Component', () => {
  const mockOnClose = vi.fn()
  const defaultProps = {
    isOpen: true,
    onClose: mockOnClose,
    title: MOCK_TITLE,
    message: MOCK_MESSAGE
  }

  beforeEach(() => {
    mockOnClose.mockClear()
  })

  it('does not render when closed', () => {
    const { container } = render(
      <Modal
        {...defaultProps}
        isOpen={false}
      />
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('renders and updates its accessible title and message without interpreting text as HTML', () => {
    const { rerender } = render(<Modal {...defaultProps} />)

    expect(screen.getByRole('dialog', { name: MOCK_TITLE })).toHaveAccessibleDescription(
      MOCK_MESSAGE
    )
    expect(screen.getByRole('heading', { name: MOCK_TITLE })).toBeInTheDocument()
    expect(screen.getByText(MOCK_MESSAGE)).toBeInTheDocument()

    const title = 'Updated <>&" title'
    const message = 'Updated <strong>message</strong> & details'

    rerender(
      <Modal
        {...defaultProps}
        title={title}
        message={message}
      />
    )

    expect(screen.getByRole('dialog', { name: title })).toHaveAccessibleDescription(message)
    expect(screen.getByRole('heading', { name: title })).toHaveTextContent(title)
    expect(screen.getByText(message)).toBeInTheDocument()
    expect(screen.queryByText(MOCK_MESSAGE)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: MOCK_TITLE })).not.toBeInTheDocument()
  })

  it.each([
    { label: 'success', type: 'success', icon: '✓', className: styles.success },
    { label: 'error', type: 'error', icon: '✕', className: styles.error },
    { label: 'default', type: undefined, icon: '✓', className: styles.success }
  ] as const)('renders the $label icon and visual variant', ({ type, icon, className }) => {
    render(
      <Modal
        {...defaultProps}
        type={type}
      />
    )

    expect(screen.getByText(icon)).toHaveClass(styles.modalIcon, className)
  })

  it.each(['Fechar mensagem', 'OK'])('closes once through the %s button', async (name) => {
    const user = userEvent.setup()

    render(<Modal {...defaultProps} />)
    await user.click(screen.getByRole('button', { name }))

    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('closes once when clicking outside the content', async () => {
    const user = userEvent.setup()

    render(<Modal {...defaultProps} />)
    await user.click(screen.getByRole('dialog', { name: MOCK_TITLE }))

    expect(mockOnClose).toHaveBeenCalledTimes(1)
  })

  it('stays open when clicking its content', async () => {
    const user = userEvent.setup()

    render(<Modal {...defaultProps} />)
    await user.click(screen.getByRole('heading', { name: MOCK_TITLE }))
    await user.click(screen.getByText(MOCK_MESSAGE))

    expect(mockOnClose).not.toHaveBeenCalled()
  })

  it('names the dialog and description, focuses confirmation, and restores the opener after cancel', async () => {
    function Example() {
      const [open, setOpen] = useState(false)

      return (
        <>
          <button onClick={() => setOpen(true)}>Open message</button>
          <Modal
            isOpen={open}
            onClose={() => setOpen(false)}
            title="Saved"
            message="Your changes were saved"
          />
        </>
      )
    }

    render(<Example />)
    const user = userEvent.setup()
    const opener = screen.getByRole('button', { name: 'Open message' })

    await user.tab()
    expect(opener).toHaveFocus()
    await user.keyboard('{Enter}')
    const dialog = screen.getByRole('dialog', { name: 'Saved' })

    expect(dialog).toHaveAccessibleDescription('Your changes were saved')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus()
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })
})
