/* Niche sign-in config. Client IDs are public (not secrets). Empty = that service falls back to YouTube.
   Register each app at the service's developer site with redirect URI = this site's origin + "/". */
window.NICHE_CONFIG = {
  redirectUri: location.origin + '/',
  clientIds: {
    spotify: '',     // developer.spotify.com/dashboard
    google: '',      // console.cloud.google.com (YouTube Music, YouTube Data API v3)
    soundcloud: '',  // soundcloud.com/you/apps
    amazon: '',      // developer.amazon.com (Login with Amazon)
    deezer: '',      // developers.deezer.com/myapps
    tidal: ''        // developer.tidal.com
  },
  appleDeveloperToken: '' // MusicKit JWT from your server; never commit the private key
};
