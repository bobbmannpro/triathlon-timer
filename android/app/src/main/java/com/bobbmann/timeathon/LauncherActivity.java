// 2026-12-16: Timeathon Android app. A Trusted Web Activity: timeathon.com runs full screen in Chrome's engine,
// so Google sign-in, GPS, keep-screen-on, share and vibration all work the same as on the website.
package com.bobbmann.timeathon;

import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0 Oreo and below.
        // See https://github.com/GoogleChromeLabs/bubblewrap/issues/496
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    @Override
    protected Uri getLaunchingUrl() {
        // ?app=android tells the web app it is inside the Play Store app (so it hides web-only buttons such as
        // Subscribe and the install bar). The web app remembers it for the session.
        Uri uri = super.getLaunchingUrl();
        try {
            if (uri.getQueryParameter("app") == null) {
                uri = uri.buildUpon().appendQueryParameter("app", "android").build();
            }
        } catch (Exception e) { /* keep the plain URL */ }
        return uri;
    }
}
