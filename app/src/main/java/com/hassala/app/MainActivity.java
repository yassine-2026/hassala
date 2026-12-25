package com.hassala.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String ORIGIN = "https://hassala.local/";
    private WebView web;
    private long lastBack = 0L;
    private boolean usedFallback = false;
    private Vibrator vibrator;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme);
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(Color.parseColor("#070B14"));
            getWindow().setNavigationBarColor(Color.parseColor("#070B14"));
        }

        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070B14"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }

        web.addJavascriptInterface(new Bridge(), "Android");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serve(request.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                return serve(Uri.parse(url));
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                /* Safety net: if the intercepted https origin ever fails, fall back to file:// */
                if (failingUrl != null && failingUrl.startsWith("https://hassala.local") && !usedFallback) {
                    usedFallback = true;
                    view.getSettings().setAllowFileAccess(true);
                    view.loadUrl("file:///android_asset/www/index.html");
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // keep everything inside the app / offline
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                return true;
            }
        });

        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }

    /** Serves the bundled web app from assets under a stable https origin. */
    private WebResourceResponse serve(Uri uri) {
        try {
            if (uri == null || uri.getHost() == null || !"hassala.local".equals(uri.getHost())) {
                return null;
            }
            String path = uri.getPath();
            if (path == null || path.equals("/")) path = "/index.html";
            path = path.substring(1);
            if (path.contains("..")) return null;

            InputStream is = getAssets().open("www/" + path);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            String mime = guessMime(path);
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, is);
        } catch (Exception e) {
            return null;
        }
    }

    private String guessMime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".woff")) return "font/woff";
        if (path.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    // ---------------------------------------------------------------- bridge

    public class Bridge {

        @JavascriptInterface
        public void haptic(int ms) {
            try {
                if (vibrator == null || !vibrator.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(ms,
                            VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    vibrator.vibrate(ms);
                }
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "1.0.0";
            }
        }

        /** Saves a base64 PNG into Pictures/Hassala and opens the native share sheet. */
        @JavascriptInterface
        public void shareImage(String base64, String fileName) {
            try {
                String clean = base64;
                int comma = clean.indexOf(',');
                if (clean.startsWith("data:") && comma > 0) clean = clean.substring(comma + 1);
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                Uri uri = saveToPictures(bytes, fileName);
                if (uri == null) {
                    uiToast("تعذّر حفظ الصورة");
                    return;
                }
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("image/png");
                send.putExtra(Intent.EXTRA_STREAM, uri);
                send.putExtra(Intent.EXTRA_TEXT, "حصّالة — تحديات الادخار");
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(send, "مشاركة البطاقة"));
            } catch (Exception e) {
                uiToast("تعذّر المشاركة");
            }
        }

        /** Saves a base64 file (JSON backup, image…) into Downloads and reports the path. */
        @JavascriptInterface
        public void saveFile(String base64, String fileName, String mime) {
            try {
                String clean = base64;
                int comma = clean.indexOf(',');
                if (clean.startsWith("data:") && comma > 0) clean = clean.substring(comma + 1);
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                ContentValues values = new ContentValues();
                values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
                values.put(MediaStore.MediaColumns.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Hassala");
                }
                Uri item = getContentResolver().insert(
                        MediaStore.Files.getContentUri("external"), values);
                if (item == null) { uiToast("تعذّر الحفظ"); return; }
                OutputStream os = getContentResolver().openOutputStream(item);
                if (os == null) { uiToast("تعذّر الحفظ"); return; }
                os.write(bytes); os.flush(); os.close();
                uiToast("تم الحفظ في Downloads/Hassala");
            } catch (Exception e) {
                uiToast("تعذّر الحفظ");
            }
        }

        @JavascriptInterface
        public void toast(String msg) {
            uiToast(msg);
        }

        @JavascriptInterface
        public boolean isNative() {
            return true;
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() {
                public void run() {
                    finishAffinity();
                }
            });
        }
    }

    private void uiToast(final String msg) {
        runOnUiThread(new Runnable() {
            public void run() {
                Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private Uri saveToPictures(byte[] bytes, String fileName) {
        try {
            String name = (fileName == null || fileName.isEmpty())
                    ? "hassala-" + System.currentTimeMillis() + ".png" : fileName;
            if (!name.endsWith(".png")) name = name + ".png";

            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Hassala");
            }
            Uri collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
            Uri item = getContentResolver().insert(collection, values);
            if (item == null) return null;
            OutputStream os = getContentResolver().openOutputStream(item);
            if (os == null) return null;
            os.write(bytes);
            os.flush();
            os.close();
            return item;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------------------------------------------------------------- back

    @Override
    public void onBackPressed() {
        web.evaluateJavascript(
                "(function(){try{return (window.HS && window.HS.onBack && window.HS.onBack())?'1':'0';}catch(e){return '0';}})()",
                value -> {
                    boolean handled = value != null && value.contains("1");
                    if (!handled) {
                        long now = System.currentTimeMillis();
                        if (now - lastBack < 2200) {
                            finishAffinity();
                        } else {
                            lastBack = now;
                            web.evaluateJavascript(
                                    "window.HS && window.HS.toast && window.HS.toast('اضغط رجوع مرة أخرى للخروج')",
                                    null);
                        }
                    }
                });
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }
}
