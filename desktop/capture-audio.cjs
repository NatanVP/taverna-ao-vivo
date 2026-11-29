// Electron 44.7.0 passes this Chromium device ID through unchanged.
// Unlike ordinary loopback it excludes this Electron application's process tree.
// Source: electron_browser_context.cc, DisplayMediaDeviceChosen; PR #52455.
const EXCLUDE_RODA = 'loopbackWithoutChrome';
function windowsCaptureAudio({requested,release,include}) {
  if (!requested || !include) return undefined;
  // OBS supports process capture on updated Windows 10 2004+ (build 19041).
  // Do not use the Microsoft sample SDK floor (20348) as an OS exclusion.
  // https://obsproject.com/kb/application-audio-capture-guide
  if (Number(String(release).split('.')[2]) < 19041 || !/^\d+\.\d+\.\d+$/.test(release)) return undefined;
  return EXCLUDE_RODA;
}
module.exports={EXCLUDE_RODA,windowsCaptureAudio};
