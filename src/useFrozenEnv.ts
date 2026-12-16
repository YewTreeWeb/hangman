// On Vercel the varlock CLI isn't in the function, so varlock/auto-load boots
// from the file `varlock freeze` wrote during the build. Imported before it.
process.env._VARLOCK_USE_FROZEN_ENV = "1";
