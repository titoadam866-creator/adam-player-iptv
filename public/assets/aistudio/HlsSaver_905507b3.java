package com.redplayer.app;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.*;

/** Saves a finished (VOD) HLS playlist into one file. Pure Java. */
class HlsSaver {
  interface Progress { void update(int done, int total); boolean cancelled(); }
  static class Plan { List<URL> parts = new ArrayList<URL>(); boolean mp4; }

  private static HttpURLConnection open(URL url, String ua) throws IOException {
    for (int hop = 0; hop < 6; hop++) {
      HttpURLConnection c = (HttpURLConnection) url.openConnection();
      c.setConnectTimeout(20000);
      c.setReadTimeout(30000);
      c.setInstanceFollowRedirects(false);
      c.setRequestProperty("User-Agent", ua);
      int code = c.getResponseCode();
      String location = c.getHeaderField("Location");
      if (code >= 300 && code < 400 && location != null) { url = new URL(url, location); c.disconnect(); continue; }
      if (code >= 400) throw new IOException("السيرفر رفض الطلب (" + code + ")");
      return c;
    }
    throw new IOException("تحويلات كثيرة من السيرفر");
  }

  static Plan plan(String address, String ua) throws IOException {
    URL url = new URL(address);
    for (int depth = 0; depth < 3; depth++) {
      HttpURLConnection c = open(url, ua);
      URL base = c.getURL();
      BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
      List<String> lines = new ArrayList<String>();
      String line;
      while ((line = in.readLine()) != null) lines.add(line.trim());
      in.close();
      if (lines.isEmpty() || !lines.get(0).contains("#EXTM3U")) throw new IOException("الرابط ليس قائمة فيديو صالحة");

      URL best = null;
      long bestRate = -1, rate = -1;
      Plan plan = new Plan();
      boolean ended = false;
      for (String l : lines) {
        if (l.startsWith("#EXT-X-STREAM-INF")) {
          java.util.regex.Matcher m = java.util.regex.Pattern.compile("[:,]BANDWIDTH=(\\d+)").matcher(l);
          rate = m.find() ? Long.parseLong(m.group(1)) : 0;
        } else if (l.startsWith("#EXT-X-MEDIA:") && l.contains("TYPE=AUDIO") && l.contains("URI=")) {
          throw new IOException("الصوت منفصل في هذا الرابط، استخدم برنامج تحميل خارجي");
        } else if (l.startsWith("#EXT-X-KEY") && !l.contains("METHOD=NONE")) {
          throw new IOException("هذا الفيديو مشفّر ولا يمكن تحميله");
        } else if (l.startsWith("#EXT-X-BYTERANGE")) {
          throw new IOException("صيغة غير مدعومة، استخدم برنامج تحميل خارجي");
        } else if (l.startsWith("#EXT-X-MAP")) {
          if (l.contains("BYTERANGE")) throw new IOException("صيغة غير مدعومة، استخدم برنامج تحميل خارجي");
          int a = l.indexOf("URI=\""), b = l.indexOf('"', a + 5);
          URL init = new URL(base, l.substring(a + 5, b));
          if (!plan.parts.contains(init)) plan.parts.add(init);
          plan.mp4 = true;
        } else if (l.startsWith("#EXT-X-ENDLIST")) {
          ended = true;
        } else if (l.length() > 0 && !l.startsWith("#")) {
          if (rate >= 0) {
            if (rate > bestRate) { bestRate = rate; best = new URL(base, l); }
            rate = -1;
          } else plan.parts.add(new URL(base, l));
        }
      }
      if (best != null) { url = best; continue; }
      if (!ended) throw new IOException("هذا بث مباشر وليس له نهاية، لا يمكن تحميله");
      if (plan.parts.isEmpty()) throw new IOException("القائمة فارغة");
      return plan;
    }
    throw new IOException("قائمة غير مدعومة");
  }

  static void save(Plan plan, String ua, OutputStream out, Progress progress) throws IOException {
    byte[] buf = new byte[65536];
    for (int i = 0; i < plan.parts.size(); i++) {
      // Buffer each segment so a retry never leaves half a segment in the file
      ByteArrayOutputStream part = new ByteArrayOutputStream();
      for (int attempt = 1; ; attempt++) {
        if (progress.cancelled()) throw new IOException("أُلغي التحميل");
        try {
          part.reset();
          InputStream in = open(plan.parts.get(i), ua).getInputStream();
          int n;
          while ((n = in.read(buf)) > 0) part.write(buf, 0, n);
          in.close();
          break;
        } catch (IOException e) {
          if (attempt >= 3) throw e;
        }
      }
      part.writeTo(out);
      progress.update(i + 1, plan.parts.size());
    }
    out.flush();
  }
}
