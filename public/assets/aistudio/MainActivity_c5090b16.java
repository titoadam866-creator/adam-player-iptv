package com.redplayer.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.*;

public class MainActivity extends Activity {
  private static final String HOST = "redplayer.local";
  private static final String UA = "VLC/3.0.18 LibVLC/3.0.18";
  private static final int PICK = 1;
  private WebView web;
  private ValueCallback<Uri[]> fileCallback;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(0xFF070A1C);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
    s.setAllowFileAccess(false);
    web.addJavascriptInterface(new Shell(), "AndroidShell");
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        try { startActivityForResult(i, PICK); } catch (Exception e) { fileCallback = null; return false; }
        return true;
      }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        return intercept(r);
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
        if (url.startsWith("https://" + HOST + "/")) return false;
        openExternal(url);
        return true;
      }
    });
    web.loadUrl("https://" + HOST + "/index.html");
  }

  private void openExternal(String url) {
    try {
      Intent i;
      if (url.startsWith("intent:")) {
        i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
        i.setDataAndType(i.getData(), "video/*");
        i.setComponent(null);
        i.setSelector(null);
      } else if (url.startsWith("vlc://")) {
        i = new Intent(Intent.ACTION_VIEW);
        i.setPackage("org.videolan.vlc");
        i.setDataAndType(Uri.parse(url.substring(6)), "video/*");
      } else if (url.startsWith("http://") || url.startsWith("https://")) {
        i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
      } else return;
      startActivity(i);
    } catch (Exception e) {
      android.widget.Toast.makeText(this, "التطبيق المطلوب غير مثبّت", android.widget.Toast.LENGTH_SHORT).show();
    }
  }

  private WebResourceResponse intercept(WebResourceRequest r) {
    Uri u = r.getUrl();
    if (!"GET".equals(r.getMethod())) return null;
    try {
      if (HOST.equals(u.getHost())) {
        String path = u.getPath();
        if (path.startsWith("/api/")) return api(u, r.getRequestHeaders());
        if (path.equals("/")) path = "/index.html";
        try {
          return response(200, mime(path), getAssets().open("www" + path), new HashMap<String, String>());
        } catch (IOException e) { return error(404); }
      }
      // Cross-origin requests from the player (hls.js): fetch natively to bypass CORS
      String origin = r.getRequestHeaders().get("Origin");
      String scheme = u.getScheme();
      if (origin != null && ("http".equals(scheme) || "https".equals(scheme))
          && !u.getHost().endsWith("gstatic.com") && !u.getHost().endsWith("googleapis.com")) {
        return proxy(u.toString(), r.getRequestHeaders().get("Range"));
      }
    } catch (Exception e) { return error(502); }
    return null;
  }

  private WebResourceResponse api(Uri u, Map<String, String> requestHeaders) throws Exception {
    String path = u.getPath();
    String espn = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/";
    String target = null;
    if (path.equals("/api/fd")) {
      String from = u.getQueryParameter("from"), to = u.getQueryParameter("to");
      if (from == null || to == null || !from.matches("[0-9-]{10}") || !to.matches("[0-9-]{10}")) return error(400);
      return proxy("https://api.football-data.org/v4/matches?dateFrom=" + from + "&dateTo=" + to,
          null, "X-Auth-Token", header(requestHeaders, "X-Auth-Token"));
    }
    if (path.equals("/api/af")) {
      String date = u.getQueryParameter("date"), tz = u.getQueryParameter("tz");
      if (date == null || tz == null || !date.matches("[0-9-]{10}")) return error(400);
      return proxy("https://v3.football.api-sports.io/fixtures?date=" + date + "&timezone=" + Uri.encode(tz),
          null, "x-apisports-key", header(requestHeaders, "x-apisports-key"));
    }
    if (path.equals("/api/xtream") || path.equals("/api/m3u")) {
      target = u.getQueryParameter("url");
    } else if (path.equals("/api/matches")) {
      String d = u.getQueryParameter("date");
      if (d != null && d.matches("\\d{8}")) target = espn + "scoreboard?dates=" + d + "&limit=200";
    } else if (path.startsWith("/api/match/")) {
      String id = path.substring(11);
      if (id.matches("\\d{3,15}")) target = espn + "summary?event=" + id;
    }
    if (target == null || !(target.startsWith("http://") || target.startsWith("https://"))) return error(400);
    return proxy(target, null);
  }

  private static String header(Map<String, String> headers, String name) {
    for (Map.Entry<String, String> e : headers.entrySet())
      if (e.getKey().equalsIgnoreCase(name)) return e.getValue();
    return null;
  }

  private WebResourceResponse proxy(String target, String range) throws Exception {
    return proxy(target, range, null, null);
  }

  private WebResourceResponse proxy(String target, String range, String keyName, String key) throws Exception {
    URL url = new URL(target);
    HttpURLConnection c = null;
    int code = 0;
    for (int hop = 0; hop < 6; hop++) {
      c = (HttpURLConnection) url.openConnection();
      c.setConnectTimeout(20000);
      c.setReadTimeout(30000);
      c.setInstanceFollowRedirects(false);
      c.setRequestProperty("User-Agent", UA);
      if (range != null) c.setRequestProperty("Range", range);
      if (key != null && hop == 0) c.setRequestProperty(keyName, key);
      code = c.getResponseCode();
      String location = c.getHeaderField("Location");
      if (code < 300 || code >= 400 || location == null) break;
      url = new URL(url, location);
      c.disconnect();
    }
    if (code >= 300 && code < 400) return error(502);
    String type = c.getContentType() == null ? "application/octet-stream" : c.getContentType().split(";")[0].trim();
    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
    if (in == null) return error(code);
    Map<String, String> headers = new HashMap<String, String>();
    String contentRange = c.getHeaderField("Content-Range");
    if (contentRange != null) headers.put("Content-Range", contentRange);
    String p = url.getPath().toLowerCase(Locale.ROOT);
    if (code < 400 && (p.endsWith(".m3u8") || type.toLowerCase(Locale.ROOT).contains("mpegurl"))) {
      // Make playlist links absolute so they stay correct after redirects
      in = new ByteArrayInputStream(absolutize(in, url).getBytes("UTF-8"));
    }
    return response(code, type, in, headers);
  }

  private String absolutize(InputStream in, URL base) throws IOException {
    BufferedReader br = new BufferedReader(new InputStreamReader(in, "UTF-8"));
    StringBuilder out = new StringBuilder();
    String line;
    while ((line = br.readLine()) != null) {
      String t = line.trim();
      if (t.startsWith("#")) {
        int a = t.indexOf("URI=\"");
        if (a >= 0) {
          int b = t.indexOf('"', a + 5);
          if (b > a) t = t.substring(0, a + 5) + new URL(base, t.substring(a + 5, b)) + t.substring(b);
        }
      } else if (t.length() > 0) t = new URL(base, t).toString();
      out.append(t).append('\n');
    }
    br.close();
    return out.toString();
  }

  private static WebResourceResponse response(int code, String type, InputStream in, Map<String, String> h) {
    h.put("Access-Control-Allow-Origin", "https://" + HOST);
    h.put("Access-Control-Expose-Headers", "Content-Range, Content-Length");
    String reason = code == 200 ? "OK" : code == 206 ? "Partial Content" : "Error";
    return new WebResourceResponse(type, "UTF-8", code, reason, h, in);
  }

  private static WebResourceResponse error(int code) {
    return response(code < 400 ? 502 : code, "text/plain", new ByteArrayInputStream(new byte[0]), new HashMap<String, String>());
  }

  private static String mime(String p) {
    if (p.endsWith(".html")) return "text/html";
    if (p.endsWith(".js")) return "application/javascript";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".jpg")) return "image/jpeg";
    if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".svg")) return "image/svg+xml";
    return "application/octet-stream";
  }

  private String pendingUrl, pendingName;
  private boolean hlsBusy;

  private void toast(String t) {
    android.widget.Toast.makeText(this, t, android.widget.Toast.LENGTH_LONG).show();
  }

  private static boolean isHls(String url) {
    String p = Uri.parse(url).getPath();
    return p != null && p.toLowerCase(Locale.ROOT).endsWith(".m3u8");
  }

  private static String safeName(String name) {
    String n = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
    return n.length() == 0 ? "video" : n.length() > 80 ? n.substring(0, 80) : n;
  }

  private void chooseDownload(final String url, final String name) {
    if (!(url.startsWith("http://") || url.startsWith("https://"))) { toast("رابط غير صالح للتحميل"); return; }
    String[] options = { "تحميل داخل التطبيق", "تحميل ببرنامج خارجي", "نسخ رابط التحميل" };
    new AlertDialog.Builder(this).setTitle(name).setItems(options, new DialogInterface.OnClickListener() {
      public void onClick(DialogInterface d, int which) {
        if (which == 0) startDownload(url, name);
        else if (which == 1) externalDownload(url, name);
        else {
          ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText(name, url));
          toast("تم نسخ الرابط");
        }
      }
    }).setNegativeButton("إلغاء", null).show();
  }

  private void externalDownload(String url, String name) {
    Intent i = new Intent(Intent.ACTION_VIEW);
    i.setDataAndType(Uri.parse(url), isHls(url) ? "application/x-mpegURL" : "video/*");
    i.putExtra(Intent.EXTRA_TITLE, name);
    i.putExtra("title", name);
    try {
      startActivity(Intent.createChooser(i, "اختر برنامج التحميل"));
    } catch (Exception e) {
      toast("لا يوجد برنامج مناسب، ثبّت برنامج تحميل مثل 1DM");
    }
  }

  private void startDownload(String url, String name) {
    if (android.os.Build.VERSION.SDK_INT >= 23 && android.os.Build.VERSION.SDK_INT < 29
        && checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
      pendingUrl = url;
      pendingName = name;
      requestPermissions(new String[] { "android.permission.WRITE_EXTERNAL_STORAGE" }, 2);
      return;
    }
    if (isHls(url)) { downloadHls(url, name); return; }
    try {
      String path = Uri.parse(url).getPath() == null ? "" : Uri.parse(url).getPath().toLowerCase(Locale.ROOT);
      String ext = path.matches(".*\\.(mp4|mkv|avi|mov|webm|ts|m4v|flv|mpg)$") ? path.substring(path.lastIndexOf('.')) : ".mp4";
      DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
      r.setTitle(name);
      r.addRequestHeader("User-Agent", UA);
      r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      r.setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS, "AdamPlayer/" + safeName(name) + ext);
      watch(((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r), name);
      toast("بدأ التحميل: ستجده في مجلد Download/AdamPlayer");
    } catch (Exception e) {
      toast("تعذر بدء التحميل، جرّب برنامجاً خارجياً");
    }
  }

  // Report the result of a system download, so failures are not silent
  private void watch(final long id, final String name) {
    web.postDelayed(new Runnable() {
      public void run() {
        android.database.Cursor c = ((DownloadManager) getSystemService(DOWNLOAD_SERVICE))
            .query(new DownloadManager.Query().setFilterById(id));
        if (c == null) return;
        try {
          if (!c.moveToFirst()) return;
          int status = c.getInt(c.getColumnIndex(DownloadManager.COLUMN_STATUS));
          if (status == DownloadManager.STATUS_SUCCESSFUL) toast("اكتمل تحميل " + name);
          else if (status == DownloadManager.STATUS_FAILED)
            toast("فشل تحميل " + name + " (رمز " + c.getInt(c.getColumnIndex(DownloadManager.COLUMN_REASON)) + ")");
          else web.postDelayed(this, 3000);
        } finally { c.close(); }
      }
    }, 3000);
  }

  private void downloadHls(final String url, final String name) {
    if (hlsBusy) { toast("انتظر حتى ينتهي التحميل الحالي"); return; }
    hlsBusy = true;
    final boolean[] cancel = { false };
    final ProgressDialog dialog = new ProgressDialog(this);
    dialog.setTitle(name);
    dialog.setMessage("جارٍ التحميل، لا تغلق التطبيق");
    dialog.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
    dialog.setCancelable(false);
    dialog.setButton(DialogInterface.BUTTON_POSITIVE, "إخفاء", (DialogInterface.OnClickListener) null);
    dialog.setButton(DialogInterface.BUTTON_NEGATIVE, "إلغاء التحميل", new DialogInterface.OnClickListener() {
      public void onClick(DialogInterface d, int w) { cancel[0] = true; }
    });
    dialog.show();
    new Thread(new Runnable() {
      public void run() {
        Uri media = null;
        File file = null;
        String result;
        try {
          HlsSaver.Plan plan = HlsSaver.plan(url, UA);
          String fileName = safeName(name) + (plan.mp4 ? ".mp4" : ".ts");
          OutputStream out;
          if (android.os.Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put("_display_name", fileName);
            v.put("mime_type", plan.mp4 ? "video/mp4" : "video/mp2t");
            v.put("relative_path", "Download/AdamPlayer");
            media = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v);
            out = getContentResolver().openOutputStream(media);
          } else {
            File dir = new File(android.os.Environment.getExternalStoragePublicDirectory(
                android.os.Environment.DIRECTORY_DOWNLOADS), "AdamPlayer");
            dir.mkdirs();
            file = new File(dir, fileName);
            out = new FileOutputStream(file);
          }
          try {
            HlsSaver.save(plan, UA, out, new HlsSaver.Progress() {
              public void update(final int done, final int total) {
                runOnUiThread(new Runnable() { public void run() { dialog.setMax(total); dialog.setProgress(done); } });
              }
              public boolean cancelled() { return cancel[0]; }
            });
          } finally { out.close(); }
          result = "اكتمل التحميل في Download/AdamPlayer";
        } catch (Exception e) {
          // Do not leave a broken partial file behind
          if (media != null) getContentResolver().delete(media, null, null);
          if (file != null) file.delete();
          result = e.getMessage() == null ? "فشل التحميل" : e.getMessage();
        }
        final String message = result;
        runOnUiThread(new Runnable() { public void run() {
          hlsBusy = false;
          if (!isFinishing()) dialog.dismiss();
          toast(message);
        } });
      }
    }).start();
  }

  @Override public void onRequestPermissionsResult(int req, String[] p, int[] res) {
    if (req != 2 || pendingUrl == null) return;
    if (res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) startDownload(pendingUrl, pendingName);
    else toast("لا يمكن التحميل بدون إذن التخزين");
    pendingUrl = null;
  }

  private class Shell {
    @JavascriptInterface public void download(final String url, final String name) {
      runOnUiThread(new Runnable() { public void run() { chooseDownload(url, name); } });
    }

    @JavascriptInterface public void setFullscreen(final boolean on) {
      runOnUiThread(new Runnable() { public void run() {
        setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                                   : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        getWindow().getDecorView().setSystemUiVisibility(on
            ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            : 0);
      }});
    }
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (req != PICK || fileCallback == null) return;
    fileCallback.onReceiveValue(res == RESULT_OK && data != null && data.getData() != null
        ? new Uri[] { data.getData() } : null);
    fileCallback = null;
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("window.__androidBack ? window.__androidBack() : false", new ValueCallback<String>() {
      public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); }
    });
  }

  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
