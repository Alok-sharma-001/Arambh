import { describe, it, expect, beforeEach } from 'vitest';
import { useAuthStore } from '../../store/authStore';

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      token: null,
    });
    localStorage.clear();
  });

  it('should initialize with null user and token', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
  });

  it('should set auth state on setUser and setToken', () => {
    const mockUser = { id: '1', email: 'test@arambh.dev', username: 'Mage' };
    const mockToken = 'mock-jwt-token';

    useAuthStore.getState().setUser(mockUser);
    useAuthStore.getState().setToken(mockToken);

    const state = useAuthStore.getState();
    expect(state.user).toEqual(mockUser);
    expect(state.token).toBe(mockToken);
    expect(localStorage.getItem('token')).toBe(mockToken);
  });

  it('should clear user and token on logout state cleanup', () => {
    const mockUser = { id: '1', email: 'test@arambh.dev', username: 'Mage' };
    const mockToken = 'mock-jwt-token';

    useAuthStore.getState().setUser(mockUser);
    useAuthStore.getState().setToken(mockToken);

    useAuthStore.getState().setToken(null);
    useAuthStore.getState().setUser(null);

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
