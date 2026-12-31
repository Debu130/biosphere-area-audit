package com.biosphere.areaaudit;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BiosphereNative")
public class BiosphereNativePlugin extends Plugin {

    @PluginMethod
    public void printToPdf(PluginCall call) {
        final String requestedName = call.getString("jobName", "Biosphere-Area-Audit");
        final String jobName = requestedName == null || requestedName.trim().isEmpty()
                ? "Biosphere-Area-Audit"
                : requestedName.replaceAll("[^a-zA-Z0-9._-]+", "-");

        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager printManager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (webView == null || printManager == null) {
                    call.reject("Android print service is unavailable on this device.");
                    return;
                }

                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();

                printManager.print(jobName, adapter, attributes);

                JSObject result = new JSObject();
                result.put("started", true);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Failed to open print dialog: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("Missing URL");
            return;
        }
        String url = rawUrl.trim();
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";

        try {
            Intent intent;
            if ("tel".equals(scheme)) {
                intent = new Intent(Intent.ACTION_DIAL, uri);
            } else if ("mailto".equals(scheme)) {
                intent = new Intent(Intent.ACTION_SENDTO, uri);
            } else if ("http".equals(scheme) || "https".equals(scheme) || "whatsapp".equals(scheme) || "geo".equals(scheme)) {
                intent = new Intent(Intent.ACTION_VIEW, uri);
            } else {
                call.reject("Unsupported link scheme: " + scheme);
                return;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);

            JSObject result = new JSObject();
            result.put("opened", true);
            call.resolve(result);
        } catch (ActivityNotFoundException e) {
            call.reject("No app found on this device to handle: " + scheme, e);
        } catch (Exception e) {
            call.reject("Failed to open link: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void shareFile(PluginCall call) {
        String rawFilename = call.getString("filename", "biosphere-export.json");
        String content = call.getString("content", "");
        String mimeType = call.getString("mimeType", "application/json");
        boolean isBase64 = Boolean.TRUE.equals(call.getBoolean("isBase64", false));
        String targetPackage = call.getString("targetPackage", "");

        String safeName = (rawFilename == null || rawFilename.trim().isEmpty())
                ? "biosphere-export.json"
                : new File(rawFilename).getName().replaceAll("[^a-zA-Z0-9._-]+", "-");

        try {
            File exportDir = new File(getContext().getCacheDir(), "exports");
            if (!exportDir.exists() && !exportDir.mkdirs()) {
                call.reject("Could not prepare export cache directory.");
                return;
            }

            File outFile = new File(exportDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                if (isBase64 && content != null && !content.isEmpty()) {
                    byte[] decoded = android.util.Base64.decode(content, android.util.Base64.DEFAULT);
                    fos.write(decoded);
                } else {
                    fos.write((content != null ? content : "").getBytes(StandardCharsets.UTF_8));
                }
                fos.flush();
            }

            String authority = getContext().getPackageName() + ".fileprovider";
            Uri uri = FileProvider.getUriForFile(getContext(), authority, outFile);

            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType(mimeType != null ? mimeType : "application/octet-stream");
            shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
            shareIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            boolean openedDirectTarget = false;
            if (targetPackage != null && !targetPackage.trim().isEmpty()) {
                Intent directIntent = new Intent(shareIntent);
                directIntent.setPackage(targetPackage.trim());
                directIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                if (directIntent.resolveActivity(getContext().getPackageManager()) != null) {
                    try {
                        getActivity().startActivity(directIntent);
                        openedDirectTarget = true;
                    } catch (ActivityNotFoundException ignored) {
                        openedDirectTarget = false;
                    }
                }
            }

            if (!openedDirectTarget) {
                Intent chooser = Intent.createChooser(shareIntent, "Save or Share " + safeName);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(chooser);
            }

            JSObject result = new JSObject();
            result.put("shared", true);
            result.put("directTarget", openedDirectTarget);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Failed to export file: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void startBackgroundTask(PluginCall call) {
        String title = call.getString("title", "Biosphere Audit");
        String text = call.getString("text", "Running audit in background…");
        try {
            Intent intent = new Intent(getContext(), BiosphereAuditService.class);
            intent.setAction(BiosphereAuditService.ACTION_START);
            intent.putExtra(BiosphereAuditService.EXTRA_TITLE, title);
            intent.putExtra(BiosphereAuditService.EXTRA_TEXT, text);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                getContext().startForegroundService(intent);
            } else {
                getContext().startService(intent);
            }
            JSObject result = new JSObject();
            result.put("started", true);
            call.resolve(result);
        } catch (Exception e) {
            call.resolve(new JSObject().put("started", false));
        }
    }

    @PluginMethod
    public void updateBackgroundTask(PluginCall call) {
        String title = call.getString("title", "Biosphere Audit");
        String text = call.getString("text", "Running audit in background…");
        try {
            Intent intent = new Intent(getContext(), BiosphereAuditService.class);
            intent.setAction(BiosphereAuditService.ACTION_UPDATE);
            intent.putExtra(BiosphereAuditService.EXTRA_TITLE, title);
            intent.putExtra(BiosphereAuditService.EXTRA_TEXT, text);
            getContext().startService(intent);
        } catch (Exception ignored) {
            // Safe ignore
        }
        call.resolve(new JSObject().put("updated", true));
    }

    @PluginMethod
    public void stopBackgroundTask(PluginCall call) {
        try {
            Intent intent = new Intent(getContext(), BiosphereAuditService.class);
            intent.setAction(BiosphereAuditService.ACTION_STOP);
            getContext().startService(intent);
        } catch (Exception ignored) {
            // Safe ignore
        }
        call.resolve(new JSObject().put("stopped", true));
    }
}
