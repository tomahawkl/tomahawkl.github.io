package fr.trace.trail;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Affiche l'appli web et lui prête ce qu'un navigateur refuse : la position écran éteint, la voix et l'enregistrement direct du GPX. */
public class Accueil extends Activity implements Suivi.Ecoute {
  static final String SITE = "https://tomahawkl.github.io/trail/";
  private WebView page;
  private String titre = "";
  private GeolocationPermissions.Callback demande;
  private String origine;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    creerPage();
  }

  private void creerPage() {
    page = new WebView(this);
    page.setBackgroundColor(Color.rgb(251, 251, 248));
    WebSettings s = page.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setGeolocationEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    // Le calcul du suivi vit dans la page : Android ne doit pas la sacrifier quand l'écran s'éteint
    page.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
    page.addJavascriptInterface(new Pont(), "Natif");
    page.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (r.getUrl().toString().startsWith(SITE)) return false;
        if ("https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* aucun navigateur */ }
        return true; // seule l'appli s'ouvre ici, jamais un autre site
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='font:17px sans-serif;padding:30vh 24px;text-align:center'>La première ouverture demande du réseau.<p><a href='" + SITE + "' style='color:#24573f;font-weight:bold'>Réessayer</a>", "text/html", "utf-8", null);
      }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        if (v != page) return true; ((android.view.ViewGroup) v.getParent()).removeView(v); v.destroy(); page = null;
        if (Suivi.actif != null) Suivi.actif.panne(); creerPage(); return true;
      }
    });
    page.setWebChromeClient(new WebChromeClient() {
      @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) {
        if (!SITE.startsWith(o)) { c.invoke(o, false, false); return; }
        if (permis()) c.invoke(o, true, false); else { demande = c; origine = o; requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 2); }
      }
    });
    setContentView(page); page.loadUrl(SITE);
  }

  private boolean permis() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }

  @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
    if (n == 2 && demande != null) { demande.invoke(origine, permis(), false); demande = null; }
    if (n == 1) { if (permis()) lancer(); else js("__gpsRefus()", null); }
  }

  private void lancer() {
    Suivi.ecoute = this;
    startForegroundService(new Intent(this, Suivi.class).putExtra("titre", titre));
  }

  private void js(String code, ValueCallback<String> c) { if (page != null) page.evaluateJavascript(code, c); }

  // Chaque position part à la page ; sa réponse prouve que le suivi tourne encore
  @Override public void position(Location l) {
    js(String.format(Locale.US, "self.__gps?__gps(%.7f,%.7f,%.1f,%d,%s,%s):0", l.getLongitude(), l.getLatitude(), l.getAccuracy(), l.getTime(), l.hasBearing() ? String.valueOf(l.getBearing()) : "null", l.hasSpeed() ? String.valueOf(l.getSpeed()) : "null"), r -> { if ("1".equals(r) && Suivi.actif != null) Suivi.actif.vivant(); });
  }
  @Override public void perdu() { js("self.__gpsPerdu?__gpsPerdu():0", null); }

  @Override public void onBackPressed() { if (page != null && page.canGoBack()) page.goBack(); else moveTaskToBack(true); }

  @Override protected void onDestroy() {
    if (Suivi.ecoute == this) Suivi.ecoute = null;
    if (isFinishing()) stopService(new Intent(this, Suivi.class));
    if (page != null) { ((android.view.ViewGroup) page.getParent()).removeView(page); page.destroy(); page = null; }
    super.onDestroy();
  }

  /** Seules fonctions offertes à la page. */
  private class Pont {
    @JavascriptInterface public void suivre(String t) {
      runOnUiThread(() -> { titre = t; if (permis()) { lancer(); return; }
        requestPermissions(Build.VERSION.SDK_INT >= 33 ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS} : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1); });
    }
    /** Vrai si le service tourne encore : la page rechargée en pleine sortie reprend alors toute seule. */
    @JavascriptInterface public boolean actif() { return Suivi.actif != null; }
    @JavascriptInterface public void arreter() { runOnUiThread(() -> stopService(new Intent(Accueil.this, Suivi.class))); }
    @JavascriptInterface public void annoncer(String texte, String vibration) { runOnUiThread(() -> { if (Suivi.actif != null) Suivi.actif.annoncer(texte, vibration); }); }
    @JavascriptInterface public void gpx(String nom, String contenu) {
      try {
        ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.DISPLAY_NAME, nom.replaceAll("[^A-Za-z0-9._-]", "-")); v.put(MediaStore.Downloads.MIME_TYPE, "application/gpx+xml");
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(contenu.getBytes(StandardCharsets.UTF_8)); }
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/gpx+xml").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        runOnUiThread(() -> { Toast.makeText(Accueil.this, "GPX enregistré dans Téléchargements", Toast.LENGTH_LONG).show(); try { startActivity(Intent.createChooser(i, "Ouvrir le GPX avec")); } catch (Exception e) { /* le fichier reste dans Téléchargements */ } });
      } catch (Exception e) { runOnUiThread(() -> Toast.makeText(Accueil.this, "GPX non enregistré : " + e.getMessage(), Toast.LENGTH_LONG).show()); }
    }
  }
}
