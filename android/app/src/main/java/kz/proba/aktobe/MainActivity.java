package kz.proba.aktobe;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/**
 * Главный (и единственный) экран приложения.
 * BridgeActivity из Capacitor открывает сайт из папки assets/public внутри APK.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Свой плагин нужно зарегистрировать до super.onCreate
        registerPlugin(PrinterPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
