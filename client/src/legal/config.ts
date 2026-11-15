/** Shown on the legal pages until the deploy defines the value (vite.config.ts warns on build). */
export const PENDING = '[definir antes de publicar]';

export const CONTROLLER_NAME: string = import.meta.env.VITE_CONTROLLER_NAME || PENDING;
export const CONTACT_EMAIL: string = import.meta.env.VITE_CONTACT_EMAIL || PENDING;
export const POLICY_VERSION = '15 de novembro de 2026';
