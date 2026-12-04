package com.nammasafe.app;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this).setOnExitAnimationListener(view -> view.remove());
        registerPlugin(SessionVaultPlugin.class);
        registerPlugin(NativeFeedbackPlugin.class);
        super.onCreate(state);
    }
}

