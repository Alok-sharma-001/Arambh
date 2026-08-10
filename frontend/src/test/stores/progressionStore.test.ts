import { describe, it, expect, beforeEach } from 'vitest';
import { useProgressionStore } from '../../store/progressionStore';

describe('progressionStore', () => {
  beforeEach(() => {
    useProgressionStore.setState({
      stats: null,
      inventory: [],
      isLoading: false,
      error: null,
    });
  });

  it('should initialize with null stats', () => {
    const state = useProgressionStore.getState();
    expect(state.stats).toBeNull();
  });

  it('should update stats when state is set', () => {
    const mockStats = {
      total_xp: 250,
      level: 2,
      current_streak: 3,
      rank_title: 'Apprentice Pyromancer',
      completed_regions: ['variables-forest'],
      player_class: 'Pyromancer',
    };

    useProgressionStore.setState({ stats: mockStats as any });

    const state = useProgressionStore.getState();
    expect(state.stats?.total_xp).toBe(250);
    expect(state.stats?.level).toBe(2);
    expect(state.stats?.current_streak).toBe(3);
  });
});
