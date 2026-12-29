package fr.trace.trail;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Affiche l'appli web et lui prête ce qu'un navigateur refuse : la position écran éteint, la voix et l'enregistrement direct du GPX. */
public class Accueil extends Activity implements Suivi.Ecoute {
  static final String SITE = "https://tomahawkl.github.io/trail/", ORIGINE = "https://tomahawkl.github.io";
  private static boolean mien(String o) { return ORIGINE.equals(o) || (ORIGINE + "/").equals(o); }
  private WebView page;
  private String titre = "", marche = "attente";
  private GeolocationPermissions.Callback demande;
  private String origine;
  private ValueCallback<Uri[]> choix; // fichier demandé par la page
  private String recu; // GPX ouvert ou partagé depuis une autre appli

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_USER_PRESENT); f.addAction(Intent.ACTION_SCREEN_ON); registerReceiver(ecranEteint, f);
    lireGpx(getIntent()); relance = b != null || arretBrutal(); // Android avait arrêté l'appli, ou elle a planté : la page remet les derniers parcours
    // Nouveau circuit du bouton retour : ignoré tant qu'Android garde l'ancien, prêt le jour où il l'abandonne
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::reculer);
    creerPage();
  }

  // Pendant le suivi, l'appli reste visible par-dessus l'écran verrouillé. La page passe en vue éco dès l'extinction, pour être prête au réveil.
  private boolean surVerrou;
  private final BroadcastReceiver ecranEteint = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) {
    boolean o = Intent.ACTION_SCREEN_OFF.equals(i.getAction()), allume = Intent.ACTION_SCREEN_ON.equals(i.getAction());
    if (o && surVerrou && !devant) revenir();
    // Android rate parfois le retour demandé à l'extinction : vérifié deux fois à l'allumage, sans jamais passer devant un appel
    if (allume) { for (int d : new int[] {250, 1100}) attente.postDelayed(() -> { if (surVerrou && !visible && verrouille() && getSystemService(android.media.AudioManager.class).getMode() == android.media.AudioManager.MODE_NORMAL) revenir(); }, d); return; }
    verrou(o);
  } };
  private final android.os.Handler attente = new android.os.Handler(android.os.Looper.getMainLooper());
  private boolean visible;
  private boolean verrouille() { return getSystemService(KeyguardManager.class).isKeyguardLocked(); }
  private void verrou(boolean o) { if (surVerrou || !o) js("self.__verrou&&__verrou(" + (o ? 1 : 0) + ")", null); }
  @Override protected void onResume() { super.onResume(); devant = visible = true; if (aFaire) { aFaire = false; creerPage(); } getSystemService(android.app.NotificationManager.class).cancel(2); verrou(verrouille()); surveiller(); }
  @Override protected void onPause() { super.onPause(); visible = false; ronde++; }
  @Override protected void onStop() { super.onStop(); if (getSystemService(android.os.PowerManager.class).isInteractive()) devant = false; }

  // Sortie en cours et une autre appli à l'écran : au verrouillage, l'appli repasse devant, pour que le prochain appui montre la vue éco.
  // Android l'interdit sans l'autorisation « Superposition » ; à défaut, on passe par une notification plein écran.
  private boolean devant;
  private void revenir() {
    Intent i = new Intent(this, Accueil.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    try {
      if (android.provider.Settings.canDrawOverlays(this)) { startActivity(i); return; }
      android.app.NotificationManager nm = getSystemService(android.app.NotificationManager.class); if (Build.VERSION.SDK_INT >= 34 && !nm.canUseFullScreenIntent()) return;
      android.app.NotificationChannel k = new android.app.NotificationChannel("retour", "Vue éco au verrouillage", android.app.NotificationManager.IMPORTANCE_HIGH); k.setSound(null, null); k.enableVibration(false); nm.createNotificationChannel(k);
      android.app.PendingIntent p = android.app.PendingIntent.getActivity(this, 2, i, android.app.PendingIntent.FLAG_IMMUTABLE);
      nm.notify(2, new android.app.Notification.Builder(this, "retour").setSmallIcon(R.drawable.marque).setContentTitle("Sortie en cours").setContentText("Touche pour la vue éco").setContentIntent(p).setFullScreenIntent(p, true).setCategory(android.app.Notification.CATEGORY_NAVIGATION).build());
    } catch (RuntimeException e) { /* Android refuse : l'écran de verrouillage normal reste */ }
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); lireGpx(i); }

  // Lecture hors du fil d'affichage, limitée à 40 Mo ; la page vient chercher le contenu
  private void lireGpx(Intent i) {
    if (i == null) return; Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData() : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
    if (u == null || !"content".equals(u.getScheme()) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    new Thread(() -> {
      try (InputStream e = getContentResolver().openInputStream(u)) {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] t = new byte[65536]; int n; while ((n = e.read(t)) > 0) { o.write(t, 0, n); if (o.size() > 40_000_000) throw new java.io.IOException("fichier trop gros"); }
        synchronized (this) { recu = o.toString("UTF-8"); } runOnUiThread(() -> js("self.__gpx&&__gpx()", null));
      } catch (Exception e) { runOnUiThread(() -> Toast.makeText(this, "Fichier illisible : " + e.getMessage(), Toast.LENGTH_LONG).show()); }
    }).start();
  }

  // Barres du système et fond de la page, clairs ou sombres comme l'appli
  private void teinter(boolean o) {
    int c = o ? Color.rgb(19, 26, 23) : Color.rgb(251, 251, 248); android.view.Window w = getWindow(); w.setStatusBarColor(c); w.setNavigationBarColor(c); w.getDecorView().setBackgroundColor(c); if (page != null) page.setBackgroundColor(c);
    View d = w.getDecorView(); int f = d.getSystemUiVisibility(), clair = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; d.setSystemUiVisibility(o ? f & ~clair : f | clair);
    if (Build.VERSION.SDK_INT >= 30 && w.getInsetsController() != null) { int m = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS; w.getInsetsController().setSystemBarsAppearance(o ? 0 : m, m); }
  }

  // ---------- Retour dans l'appli : la page doit répondre et s'afficher. Sinon un message, puis une relance ----------
  private android.widget.TextView voile; // recouvre la page tant qu'elle n'a rien à montrer
  private volatile boolean relance; // la page redémarre sans que l'utilisateur l'ait demandé
  private boolean chargee, voulu; private int ronde; private long derniere = -60000;
  private void voiler(String t, View.OnClickListener c) { if (voile == null) return; voile.setText(t); voile.setOnClickListener(c); voile.setVisibility(View.VISIBLE); }
  private void devoiler() { if (voile != null) { voile.setVisibility(View.GONE); voile.setOnClickListener(null); } }
  private void surveiller() {
    if (page == null || !chargee) return; final WebView p = page; final int n = ++ronde; final boolean[] vu = {false, Suivi.actif != null}; // en sortie, seule la réponse compte
    Runnable bon = () -> { if (n != ronde || !vu[0] || !vu[1]) return; ronde++; devoiler(); regarder(p, 0); if (alerte != null) { alerte.dismiss(); alerte = null; } };
    p.invalidate(); p.evaluateJavascript("1", r -> { vu[0] = true; bon.run(); });
    if (!vu[1]) p.postVisualStateCallback(n, new WebView.VisualStateCallback() { @Override public void onComplete(long i) { vu[1] = true; bon.run(); } });
    attente.postDelayed(() -> { if (n == ronde && visible && page == p && Suivi.actif == null) voiler("L'appli se réveille", null); }, 2500);
    attente.postDelayed(() -> { if (n != ronde || !visible || page != p) return; if (Suivi.actif != null) proposer(); else { noter("page figée, relancée"); relancer(false); } }, 10000);
  }
  // La page répond mais l'écran peut rester vide : on regarde ce qui est vraiment affiché. Une seule couleur partout n'est jamais normal :
  // on fait redessiner la page, puis on la raccroche à la fenêtre, et seulement si rien n'y fait on la relance
  private void regarder(WebView p, int fois) {
    final int n = ronde; attente.postDelayed(() -> {
      if (n != ronde || page != p || !visible || !chargee || voile == null || voile.getVisibility() == View.VISIBLE || getWindow().peekDecorView() == null || p.getWidth() == 0) return;
      final android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(216, 480, android.graphics.Bitmap.Config.ARGB_8888);
      try { android.view.PixelCopy.request(getWindow(), b, r -> {
        if (r != android.view.PixelCopy.SUCCESS || n != ronde || page != p || !visible) return;
        if (!uni(b)) { if (fois > 0) noter("écran vide, rétabli par le geste " + fois); return; }
        if (fois == 0) { p.setVisibility(View.INVISIBLE); attente.post(() -> p.setVisibility(View.VISIBLE)); regarder(p, 1); return; }
        if (fois == 1) { android.view.ViewGroup g = (android.view.ViewGroup) p.getParent(); if (g != null) { g.removeView(p); g.addView(p, 0); p.requestFocus(); } regarder(p, 2); return; }
        noter("écran vide, page relancée"); if (Suivi.actif != null) proposer(); else relancer(false);
      }, attente); } catch (IllegalArgumentException e) { /* fenêtre pas encore prête */ }
    }, fois == 0 ? 800 : 1200);
  }
  private static boolean uni(android.graphics.Bitmap b) {
    int[] t = new int[b.getWidth() * b.getHeight()]; b.getPixels(t, 0, b.getWidth(), 0, 0, b.getWidth(), b.getHeight()); int c = t[t.length / 2];
    for (int v : t) if (Math.abs((v >> 16 & 255) - (c >> 16 & 255)) > 6 || Math.abs((v >> 8 & 255) - (c >> 8 & 255)) > 6 || Math.abs((v & 255) - (c & 255)) > 6) return false; return true;
  }

  // ---------- Journal des arrêts : gardé sur le téléphone, lu dans la page Sauvegarde ----------
  private void noter(String quoi) {
    android.content.SharedPreferences s = getSharedPreferences("journal", MODE_PRIVATE); String[] l = s.getString("l", "").split("\n"); StringBuilder o = new StringBuilder(System.currentTimeMillis() + "|" + quoi);
    for (int i = 0; i < l.length && i < 11; i++) if (!l[i].isEmpty()) o.append("\n").append(l[i]); s.edit().putString("l", o.toString()).apply();
  }
  private java.util.List<android.app.ApplicationExitInfo> arrets() { return Build.VERSION.SDK_INT < 30 ? new java.util.ArrayList<>() : getSystemService(android.app.ActivityManager.class).getHistoricalProcessExitReasons(null, 0, 10); }
  private static boolean anormal(int r) { return r == android.app.ApplicationExitInfo.REASON_LOW_MEMORY || r == android.app.ApplicationExitInfo.REASON_CRASH || r == android.app.ApplicationExitInfo.REASON_CRASH_NATIVE || r == android.app.ApplicationExitInfo.REASON_ANR || r == android.app.ApplicationExitInfo.REASON_SIGNALED || r == android.app.ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE; }
  // Vrai si le dernier arrêt n'était pas voulu ; chaque arrêt n'est pris en compte qu'une fois
  private boolean arretBrutal() {
    try { java.util.List<android.app.ApplicationExitInfo> l = arrets(); if (l.isEmpty()) return false; android.content.SharedPreferences s = getSharedPreferences("journal", MODE_PRIVATE); long t = l.get(0).getTimestamp(), vu = s.getLong("vu", 0); s.edit().putLong("vu", t).apply(); return t > vu && vu > 0 && anormal(l.get(0).getReason()); } catch (RuntimeException e) { return false; }
  }
  // Pendant une sortie, rien n'est relancé sans accord
  private android.app.AlertDialog alerte;
  private void proposer() {
    if (alerte != null || isFinishing()) return;
    alerte = new android.app.AlertDialog.Builder(this).setTitle("L'appli ne répond plus").setMessage("Relancer la page ? La trace déjà enregistrée est gardée et le suivi reprend tout seul.").setPositiveButton("Relancer", (d, w) -> { alerte = null; relancer(true); }).setNegativeButton("Attendre", (d, w) -> alerte = null).setOnCancelListener(d -> alerte = null).show();
  }
  private void relancer(boolean accord) {
    if (page == null) return; long t = android.os.SystemClock.elapsedRealtime();
    if (!accord && t - derniere < 60000) { voiler("L'appli ne répond pas.\nTouche ici pour la relancer.", v -> relancer(true)); return; }
    derniere = t; voulu = true; voiler("L'appli redémarre", null); WebViewRenderProcess q = page.getWebViewRenderProcess();
    if (q == null || !q.terminate()) refaire(); // arrêtée, la page est recréée par onRenderProcessGone
  }
  private boolean aFaire; // page à recréer au prochain affichage
  private void refaire() {
    WebView v = page; if (v != null) { ((android.view.ViewGroup) v.getParent()).removeView(v); v.destroy(); page = null; }
    if (Suivi.actif != null && !voulu) Suivi.actif.panne(); voulu = false; relance = true;
    // Appli derrière ou écran éteint : la page n'est recréée qu'au retour, sinon Android manque de mémoire et l'arrête encore
    if (!visible && Suivi.actif == null) { chargee = false; ronde++; aFaire = true; return; } creerPage();
  }

  private void creerPage() {
    chargee = false; ronde++;
    // Pendant une mise à jour du moteur web d'Android, il peut manquer quelques secondes
    try { page = new WebView(this); } catch (RuntimeException e) {
      page = null; android.widget.TextView t = new android.widget.TextView(this); t.setText("Android met à jour son moteur web.\nTouche ici pour réessayer."); t.setTextSize(18); t.setGravity(android.view.Gravity.CENTER); t.setOnClickListener(v -> creerPage()); setContentView(t); return;
    }
    page.setBackgroundColor(Color.rgb(251, 251, 248)); teinter(getSharedPreferences("appli", MODE_PRIVATE).getBoolean("sombre", false));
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
      @Override public void onPageCommitVisible(WebView v, String u) { if (v == page) { chargee = true; devoiler(); } }
      @Override public void onPageFinished(WebView v, String u) { if (v == page) { chargee = true; devoiler(); if (visible) regarder(v, 0); } }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        if (v == page) { if (!voulu) noter(d.didCrash() ? "page plantée" : "page arrêtée par Android (mémoire)"); refaire(); } return true;
      }
    });
    page.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) {
        if (choix != null) choix.onReceiveValue(null); choix = c;
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 3); return true; } catch (Exception e) { choix = null; return false; }
      }
      // Notes vocales : micro seul, et pour ce site seulement
      @Override public void onPermissionRequest(PermissionRequest r) {
        if (!mien(r.getOrigin().toString()) || !java.util.Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { r.deny(); return; }
        if (micro()) accorder(r); else { if (demandeMicro != null) demandeMicro.deny(); demandeMicro = r; requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 4); }
      }
      @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) {
        if (!mien(o)) { c.invoke(o, false, false); return; }
        if (permis()) c.invoke(o, true, false); else { demande = c; origine = o; requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 2); }
      }
    });
    // Si Android étend l'appli sous ses barres (obligatoire pour les applis récentes), la page garde sa place ; sinon ces marges valent zéro
    android.widget.FrameLayout cadre = new android.widget.FrameLayout(this); cadre.addView(page);
    boolean o = getSharedPreferences("appli", MODE_PRIVATE).getBoolean("sombre", false); final android.widget.TextView e = voile = new android.widget.TextView(this); e.setTextSize(18); e.setGravity(android.view.Gravity.CENTER); e.setBackgroundColor(o ? Color.rgb(19, 26, 23) : Color.rgb(251, 251, 248)); e.setTextColor(o ? Color.rgb(230, 236, 232) : Color.rgb(36, 87, 63)); cadre.addView(e);
    if (relance) e.setText("L'appli redémarre"); else attente.postDelayed(() -> { if (voile == e && !chargee) e.setText("Ouverture de l'appli"); }, 900); // une ouverture normale n'affiche rien
    if (Build.VERSION.SDK_INT >= 30) cadre.setOnApplyWindowInsetsListener((v, i) -> { android.graphics.Insets m = i.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime()); v.setPadding(m.left, m.top, m.right, m.bottom); return android.view.WindowInsets.CONSUMED; });
    setContentView(cadre); page.loadUrl(SITE);
  }

  @Override protected void onActivityResult(int n, int r, Intent i) {
    if (n != 3) { super.onActivityResult(n, r, i); return; }
    if (choix != null) choix.onReceiveValue(r == RESULT_OK && i != null && i.getData() != null ? new Uri[]{i.getData()} : null); choix = null;
  }

  private PermissionRequest demandeMicro;
  private boolean micro() { return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }
  private void accorder(PermissionRequest r) { r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); }
  private boolean permis() { return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }

  @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
    if (n == 4 && demandeMicro != null) { if (micro()) accorder(demandeMicro); else demandeMicro.deny(); demandeMicro = null; }
    if (n == 2 && demande != null) { demande.invoke(origine, permis(), false); demande = null; }
    if (n == 1) { if (permis()) lancer(); else js("__gpsRefus()", null); }
  }

  private void lancer() {
    Suivi.ecoute = this;
    try { startForegroundService(new Intent(this, Suivi.class).putExtra("titre", titre).putExtra("marche", marche)); } catch (RuntimeException e) { refuse(); }
  }

  private void js(String code, ValueCallback<String> c) { if (page != null) page.evaluateJavascript(code, c); }

  // Chaque position part à la page ; sa réponse prouve que le suivi tourne encore
  @Override public void position(Location l) {
    js(String.format(Locale.US, "self.__gps?__gps(%.7f,%.7f,%.1f,%d,%s,%s):0", l.getLongitude(), l.getLatitude(), l.getAccuracy(), l.getTime(), l.hasBearing() ? String.valueOf(l.getBearing()) : "null", l.hasSpeed() ? String.valueOf(l.getSpeed()) : "null"), r -> { if ("1".equals(r) && Suivi.actif != null) Suivi.actif.vivant(); });
  }
  @Override public void refuse() { js("self.__suiviRefuse?__suiviRefuse():0", null); Toast.makeText(this, "Android a refusé le suivi. Laisse l'appli à l'écran et relance-le.", Toast.LENGTH_LONG).show(); }
  @Override public void perdu() { js("self.__gpsPerdu?__gpsPerdu():0", null); }

  @Override public void onBackPressed() { reculer(); }
  private void reculer() { if (surVerrou && verrouille()) return; if (page != null && page.canGoBack()) page.goBack(); else moveTaskToBack(true); }

  @Override protected void onDestroy() {
    unregisterReceiver(ecranEteint); if (Suivi.ecoute == this) Suivi.ecoute = null;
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
    /** À vélo, téléphone au guidon : l'écran reste allumé pendant le suivi. */
    @JavascriptInterface public void ecran(boolean o) { runOnUiThread(() -> { if (o) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }); }
    @JavascriptInterface public void verrou(boolean o) { runOnUiThread(() -> { surVerrou = o; setShowWhenLocked(o); }); }
    /** oui, pause ou attente : règle le sigle de la barre d'état. */
    @JavascriptInterface public void enregistrement(String m) { runOnUiThread(() -> { marche = m; if (Suivi.actif != null) Suivi.actif.marche(m); }); }
    /** Vrai une seule fois, quand la page a redémarré toute seule. */
    @JavascriptInterface public boolean relance() { boolean r = relance; relance = false; return r; }
    /** Derniers arrêts, un par ligne : heure en millisecondes, puis la cause. Rien d'autre que l'état de l'appli. */
    @JavascriptInterface public String journal() {
      StringBuilder o = new StringBuilder(getSharedPreferences("journal", MODE_PRIVATE).getString("l", ""));
      try { for (android.app.ApplicationExitInfo x : arrets()) o.append("\n").append(x.getTimestamp()).append("|appli arrêtée, cause ").append(x.getReason()).append(", signal ").append(x.getStatus()).append(", importance ").append(x.getImportance()).append(", ").append(x.getPss() / 1024).append(" Mo").append(x.getDescription() == null ? "" : ", " + x.getDescription().replace('\n', ' ')); } catch (RuntimeException e) { /* ancien Android */ }
      return o.toString().trim();
    }
    @JavascriptInterface public boolean superposition() { return android.provider.Settings.canDrawOverlays(Accueil.this); }
    @JavascriptInterface public void demanderSuperposition() { runOnUiThread(() -> { try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } }); }
    @JavascriptInterface public void deverrouiller() { runOnUiThread(() -> getSystemService(KeyguardManager.class).requestDismissKeyguard(Accueil.this, null)); }
    @JavascriptInterface public void sombre(boolean o) { runOnUiThread(() -> { getSharedPreferences("appli", MODE_PRIVATE).edit().putBoolean("sombre", o).apply(); teinter(o); }); }
    @JavascriptInterface public String gpxRecu() { synchronized (Accueil.this) { String t = recu; recu = null; return t; } }
    @JavascriptInterface public void arreter() { runOnUiThread(() -> stopService(new Intent(Accueil.this, Suivi.class))); }
    @JavascriptInterface public void annoncer(String texte, String vibration) { runOnUiThread(() -> { if (Suivi.actif != null) Suivi.actif.annoncer(texte, vibration); }); }
    @JavascriptInterface public void gpx(String nom, String contenu) { ranger(nom, contenu.getBytes(StandardCharsets.UTF_8), "application/gpx+xml"); }
    /** Fichier binaire (.fit), transmis en base 64. */
    @JavascriptInterface public void fichier(String nom, String b64, String type) { byte[] o; try { o = android.util.Base64.decode(b64, android.util.Base64.DEFAULT); } catch (IllegalArgumentException e) { return; } ranger(nom, o, type); }
    private void ranger(String nom, byte[] contenu, String type) {
      try {
        ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.DISPLAY_NAME, nom.replaceAll("[^A-Za-z0-9._-]", "-")); v.put(MediaStore.Downloads.MIME_TYPE, type);
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (u == null) throw new java.io.IOException("Téléchargements inaccessible");
        try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(contenu); }
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        runOnUiThread(() -> { Toast.makeText(Accueil.this, "Fichier enregistré dans Téléchargements", Toast.LENGTH_LONG).show(); if (type.contains("gpx")) try { startActivity(Intent.createChooser(i, "Ouvrir le GPX avec")); } catch (Exception e) { /* le fichier reste dans Téléchargements */ } });
      } catch (Exception e) { runOnUiThread(() -> Toast.makeText(Accueil.this, "Fichier non enregistré : " + e.getMessage(), Toast.LENGTH_LONG).show()); }
    }
  }
}
