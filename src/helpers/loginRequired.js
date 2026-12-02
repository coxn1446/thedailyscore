import toast from 'react-hot-toast';

export const LOGIN_REQUIRED_TOAST = 'You must log in to do that';

export const notifyLoginRequired = () => {
  toast.error(LOGIN_REQUIRED_TOAST);
};
