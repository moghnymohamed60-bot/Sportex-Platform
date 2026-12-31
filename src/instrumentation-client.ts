import { config } from 'zod/v4/core';

// Zod tests whether it may build code from text. The content security policy forbids that, and
// each try shows as a problem in the browser.
config({ jitless: true });
