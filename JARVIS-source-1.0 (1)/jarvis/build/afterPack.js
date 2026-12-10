'use strict';
// Runs after packaging: flips Electron "fuses" to remove debugging/backdoor features from the final EXE.
const path = require('node:path');
const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  await flipFuses(exe, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,                          // the EXE can't be abused as a Node.js runner
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false, // ignore NODE_OPTIONS injection
    [FuseV1Options.EnableNodeCliInspectArguments]: false,        // no --inspect debugging
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,                   // only the packaged app code runs
  });
  console.log('JARVIS: Electron fuses hardened →', exe);
};
