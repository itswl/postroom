/**
 * The running release, as the image was built with it (POSTROOM_VERSION, the
 * release tag), so /healthz and the MCP server name the release actually
 * running; "dev" for a build from a checkout.
 */import { envTextOpt } from './env.js';
export const APP_VERSION = envTextOpt('POSTROOM_VERSION')?.replace(/^v/, '') || 'dev';
