// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const user = { uid: 'new-user', email: 'new@example.com', displayName: 'New User', getIdToken: async () => 'test-token' };
  return { user, setDoc: vi.fn(), initialized: false, initializedAtWrite: false };
});
vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: async () => ({ user: mocks.user }),
  signInWithPopup: async () => ({ user: mocks.user }),
  signInWithEmailAndPassword: vi.fn(), sendEmailVerification: async () => {},
  sendPasswordResetEmail: vi.fn(), updateProfile: async () => {},
}));
vi.mock('firebase/firestore', () => ({ doc: () => ({}), getDoc: async () => ({ exists: () => false }), setDoc: (...args) => mocks.setDoc(...args) }));
vi.mock('./firebase.js', () => ({ db: {}, auth: { currentUser: mocks.user }, googleProvider: {}, setPersistence: async () => {}, browserLocalPersistence: {}, browserSessionPersistence: {} }));
vi.mock('@firecms/neat', () => ({ NeatGradient: class { destroy() {} } }));
vi.mock('./hooks/useAppTheme', () => ({ useAppTheme: () => ({ isLightMode: false }) }));
import Login from './Login.jsx';

beforeEach(() => {
  localStorage.clear();
  mocks.initialized = false;
  mocks.initializedAtWrite = false;
  mocks.setDoc.mockReset().mockImplementation(async () => {
    mocks.initializedAtWrite = mocks.initialized;
  });
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (url === '/api/init-user') mocks.initialized = true;
    return { ok: true };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('initializes the server-owned profile before email signup writes profile details', async () => {
  render(<MemoryRouter initialEntries={['/login?mode=signup']}><Login /></MemoryRouter>);
  for (const [placeholder, value] of [['First name', 'New'], ['Last name', 'User'], ['Email', 'new@example.com'], ['Password', 'long-test-password']]) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  }
  fireEvent.submit(screen.getByPlaceholderText('Password').closest('form'));
  await waitFor(() => expect(mocks.setDoc).toHaveBeenCalledOnce());
  expect(mocks.initializedAtWrite).toBe(true);
  expect(mocks.setDoc.mock.calls[0][1]).not.toHaveProperty('requiresEmailVerification');
});

it('initializes the server-owned profile before Google signup writes profile details', async () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.click(screen.getByText('Continue with Google'));
  await waitFor(() => expect(mocks.setDoc).toHaveBeenCalledOnce());
  expect(mocks.initializedAtWrite).toBe(true);
  expect(mocks.setDoc.mock.calls[0][1]).not.toHaveProperty('requiresEmailVerification');
});
