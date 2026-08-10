import { describe, it, expect, beforeEach } from 'vitest';
import { useToastStore } from '../../store/toastStore';

describe('toastStore', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('should add a toast notification', () => {
    useToastStore.getState().addToast({
      title: 'Quest Complete',
      description: 'You earned +50 XP!',
      type: 'xp',
    });

    const toasts = useToastStore.getState().toasts;
    expect(toasts.length).toBe(1);
    expect(toasts[0].title).toBe('Quest Complete');
  });

  it('should remove a toast by id', () => {
    useToastStore.getState().addToast({
      title: 'Toast 1',
      description: 'First toast',
    });

    const toastId = useToastStore.getState().toasts[0].id;
    useToastStore.getState().removeToast(toastId);

    const toasts = useToastStore.getState().toasts;
    expect(toasts.length).toBe(0);
  });
});
