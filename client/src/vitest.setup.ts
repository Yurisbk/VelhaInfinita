import '@testing-library/jest-dom';
import { beforeEach } from 'vitest';

// Every jsdom test starts as a returning Portuguese visitor, so the first-visit language picker stays out of the
// way. Tests of the picker itself clear this key. (Node-environment tests have no localStorage.)
beforeEach(() => {
  if (typeof localStorage !== 'undefined') localStorage.setItem('ttt_lang', 'pt');
});
