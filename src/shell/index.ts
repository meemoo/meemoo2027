// Before anything else: is this a place for the shell?
import {shellOriginOf} from '../origins.ts';

const shell = shellOriginOf(location.origin);
if (window.top !== window) {
  // In someone's frame, clicks could be stolen
  document.body.textContent = 'Meemoo opens in its own window.';
} else if (shell) {
  // Apps run on this origin: nobody should log in here
  location.replace(shell + location.pathname + location.hash);
} else import('./main.tsx');
