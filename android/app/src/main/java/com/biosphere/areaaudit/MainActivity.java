package com.biosphere.areaaudit;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BiosphereNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
