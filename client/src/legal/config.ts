/** Shown on the legal pages until the deploy defines the value (vite.config.ts warns on build). */
export const PENDING = '[definir antes de publicar]';

export const CONTROLLER_NAME: string = import.meta.env.VITE_CONTROLLER_NAME || PENDING;
export const CONTACT_EMAIL: string = import.meta.env.VITE_CONTACT_EMAIL || PENDING;
// Same date in both languages: change them together.
export const POLICY_VERSION = '27 de dezembro de 2026';
export const POLICY_VERSION_EN = 'December 27, 2026';
