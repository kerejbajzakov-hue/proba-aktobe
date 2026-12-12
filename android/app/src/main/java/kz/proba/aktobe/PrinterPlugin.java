package kz.proba.aktobe;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Печать карточки пробы.
 * В Android WebView кнопка window.print() ничего не делает, поэтому app.js
 * вызывает Capacitor.Plugins.Printer.print(), а мы открываем системную печать Android
 * (можно выбрать принтер или «Сохранить как PDF»). Стили @media print из style.css работают.
 */
@CapacitorPlugin(name = "Printer")
public class PrinterPlugin extends Plugin {

    @PluginMethod
    public void print(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            WebView webView = getBridge().getWebView();
            PrintManager printManager = (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
            String jobName = getActivity().getString(R.string.app_name);
            printManager.print(jobName, webView.createPrintDocumentAdapter(jobName), new PrintAttributes.Builder().build());
            call.resolve();
        });
    }
}
