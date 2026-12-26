import Toybox.Activity;
import Toybox.Lang;

//! Lecture de la bande d'allure cible de l'étape d'entraînement en cours.
module Cible {
    //! Renvoie [vitesse basse, vitesse haute] en m/s, ou null sans cible d'allure.
    function lire() as [Float, Float] or Null {
        var info = Activity.getCurrentWorkoutStep();
        if (info == null) {
            return null;
        }
        var etape = null as Activity.WorkoutStep or Null;
        var brute = info.step;
        if (brute instanceof Activity.WorkoutIntervalStep) {
            var repos = info.intensity == Activity.WORKOUT_INTENSITY_REST
                || info.intensity == Activity.WORKOUT_INTENSITY_RECOVERY;
            etape = (repos ? brute.restStep : brute.activeStep) as Activity.WorkoutStep or Null;
        } else if (brute instanceof Activity.WorkoutStep) {
            etape = brute;
        }
        if (etape == null) {
            return null;
        }
        if (etape.targetType != Activity.WORKOUT_STEP_TARGET_SPEED
            && etape.targetType != Activity.WORKOUT_STEP_TARGET_SPEED_LAP) {
            return null;
        }
        if (etape.targetValueLow == null || etape.targetValueHigh == null) {
            return null;
        }
        var a = enMetresParSeconde(etape.targetValueLow.toFloat());
        var b = enMetresParSeconde(etape.targetValueHigh.toFloat());
        if (a <= 0 || b <= 0) {
            return null;
        }
        return a < b ? [a, b] : [b, a];
    }

    //! L'unité n'est pas documentée et les témoignages divergent (m/s ou mm/s).
    //! Personne ne court à 50 m/s ni à 50 mm/s : la grandeur suffit à trancher.
    function enMetresParSeconde(valeur as Float) as Float {
        return valeur > 50 ? valeur / 1000 : valeur;
    }
}
