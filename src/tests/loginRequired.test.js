import toast from 'react-hot-toast';
import { LOGIN_REQUIRED_TOAST, notifyLoginRequired } from '../helpers/loginRequired';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

describe('loginRequired', () => {
  beforeEach(() => {
    toast.error.mockClear();
  });

  test('toasts that the reader must log in', () => {
    notifyLoginRequired();
    expect(toast.error).toHaveBeenCalledWith(LOGIN_REQUIRED_TOAST);
    expect(LOGIN_REQUIRED_TOAST).toBe('You must log in to do that');
  });
});
