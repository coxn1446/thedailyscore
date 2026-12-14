import toast from 'react-hot-toast';
import { sendBeacon } from './beacon';

export const LOGIN_REQUIRED_TOAST = 'You must log in to do that';

export const notifyLoginRequired = (gate) => {
  toast.error(LOGIN_REQUIRED_TOAST);
  sendBeacon({ event: 'element_click', element: 'Gate Hit', gate: gate || 'sign_in_redirect' });
};
