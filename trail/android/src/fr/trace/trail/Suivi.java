package fr.trace.trail;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.media.*;
import android.os.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;

/** Garde le GPS, la voix et les vibrations actifs écran éteint. Prévient à voix haute si le suivi lui-même s'arrête. */
public class Suivi extends Service implements LocationListener {
  interface Ecoute { void position(Location l); void perdu(); void refuse(); }
  static Ecoute ecoute;
  static Suivi actif;

  private final Handler main = new Handler(Looper.getMainLooper());
  private LocationManager gps;
  private PowerManager.WakeLock veille;
  private TextToSpeech voix;
  private boolean pret;
  private String attente;
  private AudioManager son;
  private AudioFocusRequest focus;
  private long dernierGps, dernierVivant;
  private boolean ditPerdu, ditPanne;
  private int enCours;

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    super.onCreate(); actif = this; dernierGps = dernierVivant = SystemClock.elapsedRealtime();
    son = getSystemService(AudioManager.class);
    AudioAttributes a = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
    focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(a).build();
    voix = new TextToSpeech(this, r -> { if (voix == null) return; if (r != TextToSpeech.SUCCESS || voix.setLanguage(Locale.FRANCE) < TextToSpeech.LANG_AVAILABLE) { android.widget.Toast.makeText(this, "Aucune voix française sur ce téléphone : seules les vibrations marcheront.", android.widget.Toast.LENGTH_LONG).show(); return; } voix.setAudioAttributes(a); pret = true; if (attente != null) { parler(attente); attente = null; } });
    voix.setOnUtteranceProgressListener(new UtteranceProgressListener() {
      @Override public void onStart(String i) { }
      @Override public void onDone(String i) { fini(); }
      @Override public void onError(String i) { fini(); }
      @Override public void onStop(String i, boolean x) { fini(); }
    });
  }

  private void fini() { main.post(() -> { if (--enCours <= 0) { enCours = 0; son.abandonAudioFocusRequest(focus); } }); }

  @Override public int onStartCommand(Intent i, int f, int n) {
    if (i != null && i.getStringExtra("titre") != null) titre = i.getStringExtra("titre");
    if (i != null && i.getStringExtra("marche") != null) marche = i.getStringExtra("marche");
    NotificationManager nm = getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("suivi", "Suivi du parcours", NotificationManager.IMPORTANCE_LOW));
    // Priorité normale, sans son ni vibration : sinon le sigle peut être masqué en haut de l'écran
    NotificationChannel c = new NotificationChannel("sortie", "Enregistrement en cours", NotificationManager.IMPORTANCE_DEFAULT); c.setSound(null, null); c.enableVibration(false); c.setShowBadge(false); nm.createNotificationChannel(c);
    try { startForeground(1, avis(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); } catch (RuntimeException e) { if (ecoute != null) ecoute.refuse(); stopSelf(); return START_NOT_STICKY; }
    if (veille == null) {
      veille = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "trail:suivi"); veille.acquire(24 * 3600 * 1000L);
      gps = getSystemService(LocationManager.class);
      try { gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, Looper.getMainLooper()); } catch (SecurityException | IllegalArgumentException e) { if (ecoute != null) ecoute.perdu(); }
      main.postDelayed(garde, 10000);
    }
    return START_NOT_STICKY;
  }

  // Sigle en haut à gauche : élan à l'endroit pendant l'enregistrement, à l'envers en pause ou tant que rien n'est enregistré
  private String titre = "", marche = "attente";
  private Notification avis() {
    boolean oui = "oui".equals(marche), pause = "pause".equals(marche); PendingIntent ouvrir = PendingIntent.getActivity(this, 0, new Intent(this, Accueil.class), PendingIntent.FLAG_IMMUTABLE);
    return new Notification.Builder(this, oui || pause ? "sortie" : "suivi").setSmallIcon(oui ? R.drawable.marque : R.drawable.marque_pause).setContentTitle(oui ? "Enregistrement en cours" : pause ? "Enregistrement en pause" : "Parcours ouvert, rien n'est enregistré").setContentText(titre).setContentIntent(ouvrir).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).build();
  }
  void marche(String m) { if (m.equals(marche)) return; marche = m; try { startForeground(1, avis(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION); } catch (RuntimeException e) { /* le suivi continue avec l'ancien sigle */ } }

  // Deux pannes possibles : plus de GPS, ou plus de réponse de la page qui calcule
  private final Runnable garde = new Runnable() { @Override public void run() {
    long t = SystemClock.elapsedRealtime();
    if (t - dernierGps > 30000 && !ditPerdu) { ditPerdu = true; if (ecoute != null) ecoute.perdu(); }
    if (t - dernierVivant > 40000 && t - dernierGps < 15000) panne();
    main.postDelayed(this, 10000);
  } };

  void vivant() { dernierVivant = SystemClock.elapsedRealtime(); ditPanne = false; }
  void panne() { if (ditPanne) return; ditPanne = true; annoncer("Suivi interrompu. Rouvre l'application pour le reprendre.", "0,400,150,400,150,400"); }

  @Override public void onLocationChanged(Location l) { dernierGps = SystemClock.elapsedRealtime(); ditPerdu = false; if (ecoute != null) ecoute.position(l); }
  @Override public void onProviderDisabled(String p) { ditPerdu = true; if (ecoute != null) ecoute.perdu(); }
  @Override public void onProviderEnabled(String p) { }

  void annoncer(String t, String vib) {
    if (vib != null && !vib.isEmpty()) try {
      String[] s = vib.split(","); long[] d = new long[s.length]; for (int i = 0; i < s.length; i++) d[i] = Math.min(2000, Long.parseLong(s[i].trim()));
      getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(d, -1), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
    } catch (NumberFormatException e) { /* motif inconnu */ }
    if (t != null && !t.isEmpty()) { if (pret) parler(t); else attente = t; }
  }
  // Le refus de baisser la musique (Android 17) ne doit pas faire taire la voix : on parle dans tous les cas
  private void parler(String t) { try { son.requestAudioFocus(focus); } catch (RuntimeException e) { /* musique inchangée */ } enCours++; if (voix.speak(t, TextToSpeech.QUEUE_ADD, null, "a" + SystemClock.elapsedRealtimeNanos()) != TextToSpeech.SUCCESS) fini(); }

  @Override public void onDestroy() {
    actif = null; main.removeCallbacksAndMessages(null); if (gps != null) gps.removeUpdates(this); if (veille != null && veille.isHeld()) veille.release();
    if (voix != null) { voix.stop(); voix.shutdown(); voix = null; } son.abandonAudioFocusRequest(focus); super.onDestroy();
  }
}
