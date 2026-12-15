import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useModal } from '../useModal'

const SUCCESS_TITLE = 'Success'
const SUCCESS_MESSAGE = 'Operation completed successfully'
const ERROR_TITLE = 'Error'
const ERROR_MESSAGE = 'Something went wrong'

describe('useModal', () => {
  it('initializes with the complete closed state', () => {
    const { result } = renderHook(() => useModal())

    expect(result.current.modalState).toEqual({
      isOpen: false,
      title: '',
      message: '',
      type: 'success'
    })
  })

  it.each([
    { type: 'success', method: 'showSuccess', title: SUCCESS_TITLE, message: SUCCESS_MESSAGE },
    { type: 'error', method: 'showError', title: ERROR_TITLE, message: ERROR_MESSAGE }
  ] as const)(
    'opens a $type message with its complete state',
    ({ type, method, title, message }) => {
      const { result } = renderHook(() => useModal())

      act(() => {
        result.current[method](title, message)
      })

      expect(result.current.modalState).toEqual({ isOpen: true, title, message, type })
    }
  )

  it('closes without losing the previous title, message, or type', () => {
    const { result } = renderHook(() => useModal())

    act(() => {
      result.current.showError(ERROR_TITLE, ERROR_MESSAGE)
    })

    const openedState = result.current.modalState

    expect(openedState).toEqual({
      isOpen: true,
      title: ERROR_TITLE,
      message: ERROR_MESSAGE,
      type: 'error'
    })

    act(() => {
      result.current.closeModal()
    })

    expect(result.current.modalState).toEqual({ ...openedState, isOpen: false })
  })

  it('replaces the previous message when opening a new one', () => {
    const { result } = renderHook(() => useModal())

    act(() => {
      result.current.showSuccess(SUCCESS_TITLE, SUCCESS_MESSAGE)
    })

    expect(result.current.modalState).toEqual({
      isOpen: true,
      title: SUCCESS_TITLE,
      message: SUCCESS_MESSAGE,
      type: 'success'
    })

    act(() => {
      result.current.showError(ERROR_TITLE, ERROR_MESSAGE)
    })

    expect(result.current.modalState).toEqual({
      isOpen: true,
      title: ERROR_TITLE,
      message: ERROR_MESSAGE,
      type: 'error'
    })
  })
})
