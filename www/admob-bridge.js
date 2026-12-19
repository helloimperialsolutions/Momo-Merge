/* ============================================================ FRUIT MERGE
   AdMob bridge for the Capacitor (Google Play) build.
   ------------------------------------------------------------
   The game's ad layer (detectHost / adAdMob inside index.html) already speaks
   a tiny, provider-agnostic interface:

       window.FM_ADMOB_REWARDED                 -> rewarded ad-unit id (string)
       window.FM_ADMOB_INTERSTITIAL             -> interstitial ad-unit id
       window.FM_ADMOB_BANNER                   -> banner ad-unit id
       window.AdMob.prepareRewardVideoAd({adId})-> Promise
       window.AdMob.showRewardVideoAd()         -> Promise (resolve = reward)
       window.AdMob.prepareInterstitial({adId}) -> Promise
       window.AdMob.showInterstitial()          -> Promise
       window.AdMob.showBanner({adId})          -> Promise (reserves bottom space)

   This file adapts the @capacitor-community/admob plugin (v7) to exactly that
   interface, so the SAME index.html runs unchanged on web, on portals, and on
   the Play Store -- only the ad provider differs.

   It is completely INERT unless this is a native Capacitor build AND the AdMob
   plugin is present. On the web / in the test harness it defines nothing, so
   detectHost() falls through to the built-in "demo" ad and nothing changes.

   Verified against @capacitor-community/admob@7.2.0:
     - plugin global name ............ 'AdMob'  (Capacitor.Plugins.AdMob)
     - methods ....................... initialize / prepareRewardVideoAd /
                                       showRewardVideoAd / requestConsentInfo /
                                       showConsentForm / showBanner
     - reward event string ........... 'onRewardedVideoAdReward'
   NOTE: this bridge can only be fully exercised on a real device with real ad
   unit ids; it cannot be verified in the headless test harness.            */
(function () {
  "use strict";
  try {
    var C = window.Capacitor;
    // Web build / test harness -> no Capacitor -> do nothing (demo ad stays).
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
    var P = C.Plugins && C.Plugins.AdMob;
    // Plugin not installed -> do nothing, so detectHost() falls back to demo.
    if (!P || typeof P.prepareRewardVideoAd !== "function") return;

    /* PRODUCTION: index.html ships window.FM_TESTERS_SKIP_ADS=false, so this
       bridge continues and initialises the real AdMob SDK + UMP consent. The
       guard stays for the old closed-alpha flag / rollback: if it is ever set
       true, the bridge bows out BEFORE init/consent so the UMP form and the
       AdMob SDK never wake up.                                              */
    if (window.FM_TESTERS_SKIP_ADS) return;

    /* Owner's real AdMob units (confirmed 6 Nov 2026) -- the rewarded unit
       below was earlier mislabelled as Google's test id; it is the real one.
       Production ids live here as defaults; index.html can still override:
           window.FM_ADMOB_REWARDED = "ca-app-pub-XXXX/YYYY";
       (the matching App ID sits in AndroidManifest.xml -- already correct). */
    window.FM_ADMOB_REWARDED =
      window.FM_ADMOB_REWARDED || "ca-app-pub-5002697332409715/7199766849";
    /* Real Interstitial + Banner units (AdMob, 17 Oct 2026). */
    window.FM_ADMOB_INTERSTITIAL =
      window.FM_ADMOB_INTERSTITIAL || "ca-app-pub-5002697332409715/5362484723";
    window.FM_ADMOB_BANNER =
      window.FM_ADMOB_BANNER || "ca-app-pub-5002697332409715/4472074881";

    /* Native builds reserve the banner strip once, up front. The padding class
       is deliberately independent of whether the banner is loaded/hidden so
       the game canvas box can never change mid-round (see banner lifecycle). */
    reserveBannerSpace();

    var TAG = "[FMAdMob]";
    function diag(level) {
      try {
        var args = Array.prototype.slice.call(arguments, 1);
        args.unshift(TAG);
        var c = window.console || console;
        if (level === "warn" && c.warn) c.warn.apply(c, args);
        else if (c.log) c.log.apply(c, args);
      } catch (e) {}
    }
    function errText(e) {
      if (!e) return "unknown error";
      if (typeof e === "string") return e;
      return e.message || String(e);
    }

    /* The community plugin must be initialized once before prepare/show.
       initializeForTesting:false keeps the real production units. It is called
       only AFTER UMP consent allows ad requests (same order as Google's UMP
       sample: consent first, then MobileAds.initialize).                    */
    var initPromise = null;
    function ensureInit() {
      if (!initPromise) {
        initPromise = Promise.resolve()
          .then(function () { return P.initialize({ initializeForTesting: false }); })
          .catch(function (e) {
            /* "already initialized" is harmless; log anything else for adb. */
            diag("warn", "initialize failed:", errText(e));
          });
      }
      return initPromise;
    }

    /* --- UMP consent (GDPR/EEA) gate -------------------------------------
       Google REQUIRES a consent flow for users in the EEA/UK. The plugin
       exposes Google's UMP SDK: requestConsentInfo() fetches the consent
       status from AdMob's message config (AdMob console -> Privacy &
       messaging), showConsentForm() shows it if a form is available.
       Every ad call fails closed: no consent, no ad request.

       CRITICAL Android detail (7.2.0): AdConsentExecutor reads debugGeography
       with call.getInt("debugGeography") and unboxes it straight into
       ConsentDebugSettings.Builder.setDebugGeography(int). Passing the string
       "DISABLED" made getInt() return null -> NullPointerException -> the
       plugin rejected requestConsentInfo() on EVERY Android device, so the
       gate below always failed (no rewarded, no interstitial, no banner).
       The option is an integer enum: 0 DISABLED, 1 EEA, 2 NOT_EEA, 3 US,
       4 OTHER. We pass 0 (DISABLED) so the real device region decides.     */
    var DEBUG_GEOGRAPHY_DISABLED = 0;
    var consentDone = false;
    var consentPromise = null;
    var consentFormShown = false;

    function requestConsentInfo() {
      /* plugin without UMP support (old version) -> treat as consented, the
         game must never break because the gate is missing */
      if (typeof P.requestConsentInfo !== "function") {
        return Promise.resolve({ canRequestAds: true });
      }
      return Promise.resolve(P.requestConsentInfo({
        debugGeography: DEBUG_GEOGRAPHY_DISABLED,
        tagForUnderAgeOfConsent: false
      }));
    }

    function ensureConsent() {
      if (consentDone) return Promise.resolve(true);
      if (consentPromise) return consentPromise;
      consentPromise = requestConsentInfo().then(function (info) {
        diag("log", "consent info:",
          "status=" + (info && info.status),
          "canRequestAds=" + !!(info && info.canRequestAds),
          "formAvailable=" + !!(info && info.isConsentFormAvailable));
        if (info && info.canRequestAds) {
          consentDone = true;
          return true;
        }
        /* Show the form once per app session when UMP says one is needed.
           If the player declines, later ad taps fail fast instead of
           re-opening the consent form over and over. */
        if (!consentFormShown && info && info.isConsentFormAvailable &&
            typeof P.showConsentForm === "function") {
          consentFormShown = true;
          return Promise.resolve(P.showConsentForm()).then(function (i2) {
            diag("log", "consent form result:",
              "canRequestAds=" + !!(i2 && i2.canRequestAds));
            consentDone = !!(i2 && i2.canRequestAds);
            return consentDone;
          }, function (e) {
            /* The form failed to load/show (not a player decline) -- let a
               later ad tap try again instead of latching the failure. */
            consentFormShown = false;
            throw e;
          });
        }
        diag("warn", "consent not granted (canRequestAds=false, formAvailable=" +
          !!(info && info.isConsentFormAvailable) + ")");
        return false;
      }).catch(function (e) {
        /* Transient UMP/network error: fail closed for this attempt, but do
           not latch, so the next ad tap retries the consent update. */
        diag("warn", "consent request failed:", errText(e));
        return false;
      }).then(function (ok) {
        consentPromise = null;
        return ok;
      });
      return consentPromise;
    }

    function gate(fn) {
      return ensureConsent().then(function (ok) {
        if (!ok) return Promise.reject(new Error("admob: consent not granted / no consent form available"));
        return ensureInit().then(fn);
      });
    }

    /* --- rewarded-ad event tracking --------------------------------------
       The Android plugin resolves showRewardVideoAd() only inside the reward
       callback, and its FullScreenContentCallback only *notifies* on dismiss
       or failed-to-show (the promise never settles). Without these listeners
       a user who closed a rewarded ad early left the JS promise pending
       forever. Track the events ourselves and always settle the wrapper.  */
    var rewardShow = null;

    function settleReward(ok, reason) {
      var st = rewardShow;
      if (!st || st.settled) return;
      st.settled = true;
      if (st.timer) { try { clearTimeout(st.timer); } catch (e) {} }
      rewardShow = null;
      if (ok) st.resolve(true);
      else st.reject(new Error(reason || "rewarded-ad: no reward earned"));
    }

    /* addListener may throw or return a rejected promise; neither may ever
       surface as an unhandled rejection or break the ad flow. */
    function on(event, fn) {
      try {
        var h = P.addListener(event, fn);
        if (h && typeof h.catch === "function") {
          h.catch(function (e) { diag("warn", "listener " + event + " failed:", errText(e)); });
        }
      } catch (e) {
        diag("warn", "listener " + event + " failed:", errText(e));
      }
    }

    if (typeof P.addListener === "function") {
      on("onRewardedVideoAdReward", function () {
        if (!rewardShow || rewardShow.settled) return;
        rewardShow.earned = true;
        diag("log", "rewarded ad: reward earned");
        /* Tiny beat so the plugin's own resolve lands first; payout is
           driven by the earned flag, never by promise resolution alone. */
        setTimeout(function () {
          if (rewardShow && rewardShow.earned) settleReward(true);
        }, 150);
      });
      on("onRewardedVideoAdDismissed", function () {
        if (!rewardShow) return;
        var st = rewardShow;
        diag("log", "rewarded ad: dismissed (earned=" + !!st.earned + ")");
        setTimeout(function () {
          if (rewardShow !== st) return;
          if (st.earned) settleReward(true);
          else settleReward(false, "rewarded-ad: closed before reward");
        }, 250);
      });
      on("onRewardedVideoAdFailedToShow", function (err) {
        diag("warn", "rewarded ad failed to show:", err && err.message ? err.message : "");
        settleReward(false, "rewarded-ad: failed to show");
      });
    }

    function showRewardVideoAd() {
      return ensureInit().then(function () {
        return new Promise(function (resolve, reject) {
          if (rewardShow) settleReward(false, "rewarded-ad: superseded");
          var st = { earned: false, settled: false, resolve: resolve, reject: reject, timer: null };
          rewardShow = st;
          /* Hard safety net: no matter what the native side does, the game
             promise settles within 10 minutes. */
          st.timer = setTimeout(function () {
            if (rewardShow === st) settleReward(false, "rewarded-ad: timed out");
          }, 600000);
          var p;
          try {
            p = P.showRewardVideoAd();
          } catch (e) {
            if (rewardShow === st) settleReward(false, errText(e));
            return;
          }
          Promise.resolve(p).then(function () {
            /* Plugin resolves when the reward event fires. */
            if (rewardShow !== st) return;
            st.earned = true;
            setTimeout(function () {
              if (rewardShow === st) settleReward(true);
            }, 150);
          }, function (e) {
            if (rewardShow === st) settleReward(false, errText(e));
          });
        });
      });
    }

    /* --- banner lifecycle --------------------------------------------------
       NATIVE LAYOUT INVARIANT (vc12/1.5.4): the 64px bottom strip is
       reserved once when this bridge activates and NEVER toggled by banner
       visibility. Previously bannerAdLoaded/failure/hide added/removed
       body.fm-banner-on and re-dispatched a window resize, so every show/hide
       (or a banner load landing mid-round) changed #gameCanvas' CSS box and
       forced a full layout()/physics remap. The game now hides the banner
       during active gameplay and shows it only on the game-over result card
       (state "over"; vc13/1.5.5 never requests it on the menu/home screen
       before a PLAY); the padding stays constant in native builds (non-native
       / ads-skipped hosts never reach this code). A failed load still gets
       two quiet retries (45s apart).                                        */
    var bannerRequested = false;
    var bannerId = "";
    var bannerCreated = false;
    var bannerHidden = false;
    var bannerRetryTimer = null;
    var bannerRetryCount = 0;

    /* PERF (Dec 2026): hideBanner() only pauses + GONEs the native AdView, so the
       ad's own WebView (creative JS, timers, video) stays alive inside the same
       WebView renderer process as the game, for the whole session. Destroying the
       view when the banner is dismissed frees it; the next game-over creates a
       fresh one. Flip to false to go back to the old hide/resume behaviour.   */
    var DESTROY_BANNER_ON_HIDE = true;
    function dropBanner() {
      if (DESTROY_BANNER_ON_HIDE && typeof P.removeBanner === "function") {
        return Promise.resolve(P.removeBanner()).then(function () {
          bannerCreated = false;
          bannerHidden = false;
          diag("log", "banner destroyed");
        }).catch(function (e) { diag("warn", "removeBanner failed:", errText(e)); });
      }
      bannerHidden = true;
      return Promise.resolve(P.hideBanner()).then(function () {
        diag("log", "banner hidden");
      }).catch(function (e) { diag("warn", "hideBanner failed:", errText(e)); });
    }

    function reserveBannerSpace() {
      try {
        if (!document.getElementById("fm-banner-css")) {
          var stEl = document.createElement("style");
          stEl.id = "fm-banner-css";
          stEl.textContent = "body.fm-banner-on #app{padding-bottom:64px}" +
                             "body.fm-banner-on .ov.home{padding-bottom:64px}";
          document.head.appendChild(stEl);
        }
        if (document.body) document.body.classList.add("fm-banner-on");
      } catch (e) {}
    }

    function scheduleBannerRetry() {
      if (!bannerRequested || bannerRetryTimer || bannerRetryCount >= 2) return;
      bannerRetryCount++;
      diag("log", "banner retry " + bannerRetryCount + " scheduled in 45s");
      bannerRetryTimer = setTimeout(function () {
        bannerRetryTimer = null;
        if (!bannerRequested) return;
        requestBanner(bannerId);
      }, 45000);
    }

    function requestBanner(id) {
      bannerId = id || window.FM_ADMOB_BANNER || "";
      var opts = {
        adId: bannerId,
        adSize: "ADAPTIVE_BANNER",
        position: "BOTTOM_CENTER",
        isTesting: false
      };
      return ensureInit().then(function () {
        /* Hidden while consent/init was still in flight: do not create it. */
        if (!bannerRequested) return;
        /* hideBanner() pauses and GONEs the existing AdView. The plugin's
           showBanner() only calls updateExistingAdView()->loadAd() when the
           view already exists (it never makes it VISIBLE again), so a hidden
           view must be resumed first. Older plugins without resumeBanner fall
           back to destroy + recreate. */
        if (bannerCreated && bannerHidden) {
          if (typeof P.resumeBanner === "function") {
            return Promise.resolve(P.resumeBanner()).then(function () {
              bannerHidden = false;
              return P.showBanner(opts);
            });
          }
          if (typeof P.removeBanner === "function") {
            return Promise.resolve(P.removeBanner()).then(function () {
              bannerCreated = false;
              return P.showBanner(opts);
            });
          }
        }
        return P.showBanner(opts);
      }).then(function () {
        bannerCreated = true;
        if (!bannerRequested) {
          /* hide raced the view creation: drop it right away. */
          return dropBanner();
        }
        bannerHidden = false;
        diag("log", "banner view created (waiting for load)");
      }).catch(function (e) {
        diag("warn", "showBanner failed:", errText(e));
        scheduleBannerRetry();
      });
    }

    if (typeof P.addListener === "function") {
      on("bannerAdLoaded", function () {
        diag("log", "banner loaded");
        bannerRetryCount = 0;
      });
      on("bannerAdSizeChanged", function (size) {
        if (size && size.height > 0) {
          bannerRetryCount = 0;
        }
      });
      on("bannerAdFailedToLoad", function (err) {
        diag("warn", "banner failed to load:", err && err.message ? err.message : "");
        /* The plugin destroys the AdView on a failed load, so the next
           showBanner must create a fresh view, not resume a dead one. */
        bannerCreated = false;
        bannerHidden = false;
        scheduleBannerRetry();
      });
    }

    /* Preloaded rewarded ad: the bridge keeps this cached prepare available
       for callers that explicitly ask for it. The game stopped starting
       background rewarded preloads on game over / after ad completion
       (vc15/1.5.7), so prepareRewardVideoAd normally runs on the reward tap.
       When a caller does preload, prepareRewardVideoAd consumes the cache. */
    var rewardPreload = null;

    function preloadRewardVideoAd(o) {
      var id = (o && o.adId) || window.FM_ADMOB_REWARDED;
      if (!id) return Promise.reject(new Error("admob: missing rewarded ad id"));
      if (rewardPreload && rewardPreload.id === id) return rewardPreload.promise;
      var entry = { id: id };
      entry.promise = gate(function () {
        return P.prepareRewardVideoAd({ adId: id, isTesting: false });
      }).then(function () {
        diag("log", "rewarded ad preloaded");
        return true;
      }).catch(function (e) {
        if (rewardPreload === entry) rewardPreload = null;
        diag("warn", "rewarded preload failed:", errText(e));
        throw e;
      });
      rewardPreload = entry;
      return entry.promise;
    }

    window.AdMob = {
      preloadRewardVideoAd: preloadRewardVideoAd,
      /* --- full-screen ad between games (game over) --- */
      prepareInterstitial: function (o) {
        var id = (o && o.adId) || window.FM_ADMOB_INTERSTITIAL;
        return gate(function () {
          return P.prepareInterstitial({ adId: id, isTesting: false });
        }).catch(function (e) {
          diag("warn", "prepareInterstitial failed:", errText(e));
          throw e;
        });
      },
      showInterstitial: function () {
        return ensureInit().then(function () { return P.showInterstitial(); });
      },
      /* --- persistent bottom banner: the 64px strip is permanently reserved
             on native builds; show/hide only toggles the native AdView --- */
      showBanner: function (o) {
        bannerRequested = true;
        bannerRetryCount = 0;
        if (bannerRetryTimer) {
          try { clearTimeout(bannerRetryTimer); } catch (e) {}
          bannerRetryTimer = null;
        }
        var id = (o && o.adId) || window.FM_ADMOB_BANNER;
        return ensureConsent().then(function (ok) {
          if (!ok || !bannerRequested) return;
          return requestBanner(id);
        });
      },
      hideBanner: function () {
        bannerRequested = false;
        bannerHidden = true;
        if (bannerRetryTimer) {
          try { clearTimeout(bannerRetryTimer); } catch (e) {}
          bannerRetryTimer = null;
        }
        /* No native view yet (e.g. hidden while UMP consent is still in
           flight): nothing to pause, and calling ensureInit here would
           initialize the SDK before consent resolves. The pending showBanner
           sees bannerRequested=false and stays quiet. */
        if (!bannerCreated) return Promise.resolve();
        return ensureInit().then(dropBanner);
      },
      /* future-proof hook: a "Privacy options" entry point (AdMob
         "Privacy & messaging" config) can call this from game settings */
      showPrivacyOptions: function () {
        return ensureInit().then(function () {
          if (typeof P.showPrivacyOptionsForm === "function") return P.showPrivacyOptionsForm();
        });
      },
      prepareRewardVideoAd: function (o) {
        var id = (o && o.adId) || window.FM_ADMOB_REWARDED;
        if (rewardPreload && rewardPreload.id === id) {
          var entry = rewardPreload;
          rewardPreload = null;
          diag("log", "rewarded ad: using preloaded ad");
          return entry.promise;
        }
        return gate(function () {
          return P.prepareRewardVideoAd({ adId: id, isTesting: false });
        }).catch(function (e) {
          diag("warn", "prepareRewardVideoAd failed:", errText(e));
          throw e;
        });
      },
      showRewardVideoAd: showRewardVideoAd
    };
  } catch (e) {
    /* Never let ad setup break the game. If anything throws, window.AdMob is
       left undefined and the game simply uses its demo ad.                  */
  }
})();
