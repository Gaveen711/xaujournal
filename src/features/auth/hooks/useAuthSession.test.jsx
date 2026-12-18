// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const harness = vi.hoisted(() => ({ emit: null }));
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_auth, callback) => { harness.emit = callback; return () => {}; } }));
vi.mock('../../../firebaseAuth.js', () => ({ auth: {} }));
import { useAuthSession } from './useAuthSession.js';
import { writeSessionPassword, readSessionPassword } from '../../../lib/brokerCredentials.js';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(cleanup);
it('clears this tab credentials when another tab signs out', () => {
  renderHook(useAuthSession);
  act(() => harness.emit({ uid: 'user' }));
  writeSessionPassword('user', 'broker', 'secret');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'xau-auth-hint', oldValue: 'true', newValue: null })));
  expect(readSessionPassword('user', 'broker')).toBeNull();
});
it('clears credentials on Auth sign-out without the manual sign-out helper', () => {
  renderHook(useAuthSession);
  act(() => harness.emit({ uid: 'user' }));
  writeSessionPassword('user', 'broker', 'secret');
  act(() => harness.emit(null));
  expect(readSessionPassword('user', 'broker')).toBeNull();
});
