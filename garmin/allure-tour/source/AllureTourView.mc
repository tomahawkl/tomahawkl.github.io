import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class AllureTourView extends WatchUi.DataField {
    //! Durée du lissage de l'allure instantanée, en secondes.
    const LISSAGE = 3;
    //! Durée minimale couverte par l'axe du temps, en secondes.
    const FENETRE_MIN = 60;
    //! En dessous de cette vitesse (m/s), on affiche « --:-- ».
    const VITESSE_MIN = 0.4f;
    //! Étendue minimale de l'axe des allures, en secondes par km (ou mile).
    const ETENDUE_MIN = 60.0f;
    //! Mise en allure ignorée par l'échelle au début du tour, en secondes.
    const LANCEMENT = 15;

    private var _histo as Historique;
    private var _recentes as Array<Float> = [] as Array<Float>;
    private var _vitesse as Float = 0.0f;
    private var _vitesseTour as Float = 0.0f;
    private var _cible as [Float, Float] or Null = null;

    // Compteurs relevés au début du tour ; null tant qu'ils sont à relever.
    private var _debutTemps as Number or Null = null;
    private var _debutDistance as Float = 0.0f;
    private var _dureeTour as Number = 0;

    //! Mètres par unité d'allure (km ou mile).
    private var _unite as Float = 1000.0f;
    private var _texteAllure as String;
    private var _texteMoyenne as String;

    function initialize() {
        DataField.initialize();
        _histo = new Historique();
        if (System.getDeviceSettings().paceUnits == System.UNIT_STATUTE) {
            _unite = 1609.344f;
        }
        _texteAllure = WatchUi.loadResource(Rez.Strings.Allure) as String;
        _texteMoyenne = WatchUi.loadResource(Rez.Strings.Moyenne) as String;
    }

    // ----- Événements qui ouvrent un nouveau tour

    //! Tour manuel ou automatique.
    function onTimerLap() as Void {
        nouveauTour();
    }

    //! Changement d'étape d'entraînement. Peut arriver en même temps que
    //! onTimerLap : remettre à zéro deux fois de suite est sans effet.
    function onWorkoutStepComplete() as Void {
        nouveauTour();
    }

    function onNextMultisportLeg() as Void {
        nouveauTour();
    }

    function onTimerReset() as Void {
        nouveauTour();
    }

    private function nouveauTour() as Void {
        _histo.vider();
        _recentes = [] as Array<Float>;
        _vitesse = 0.0f;
        _vitesseTour = 0.0f;
        _dureeTour = 0;
        _debutTemps = null;
        var info = Activity.getActivityInfo();
        if (info != null) {
            releverDebut(info);
        }
    }

    private function releverDebut(info as Activity.Info) as Void {
        var temps = info.timerTime;
        var distance = info.elapsedDistance;
        _debutTemps = temps == null ? 0 : temps;
        _debutDistance = distance == null ? 0.0f : distance;
    }

    // ----- Calcul, une fois par seconde, même si l'écran n'est pas affiché

    function compute(info as Activity.Info) as Void {
        _cible = Cible.lire();

        // Rien n'avance pendant une pause, manuelle ou automatique.
        if (info.timerState != Activity.TIMER_STATE_ON) {
            return;
        }
        if (_debutTemps == null) {
            releverDebut(info);
        }

        var vitesse = info.currentSpeed;
        _recentes.add(vitesse == null ? 0.0f : vitesse);
        if (_recentes.size() > LISSAGE) {
            _recentes = _recentes.slice(1, null);
        }
        var somme = 0.0f;
        for (var i = 0; i < _recentes.size(); i++) {
            somme += _recentes[i];
        }
        _vitesse = somme / _recentes.size();

        var temps = info.timerTime;
        var distance = info.elapsedDistance;
        if (temps != null && distance != null) {
            _dureeTour = temps - (_debutTemps as Number);
            if (_dureeTour > 0) {
                _vitesseTour = (distance - _debutDistance) * 1000 / _dureeTour;
            }
        }
        // La distance avance par à-coups : les toutes premières secondes du
        // tour, la moyenne n'a pas de sens et écraserait l'échelle.
        var moyenne = _dureeTour < 5000 ? _vitesse : _vitesseTour;
        _histo.ajouter(_vitesse, moyenne);
    }

    // ----- Dessin

    function onUpdate(dc as Graphics.Dc) as Void {
        var fond = getBackgroundColor();
        var clair = fond != Graphics.COLOR_BLACK;
        var encre = clair ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var gris = clair ? 0x555555 : 0xAAAAAA;
        var bleu = clair ? 0x0000FF : 0x00AAFF;
        var orange = clair ? 0xFF5500 : 0xFFAA00;
        var vert = clair ? 0xAAFFAA : 0x005500;

        dc.setColor(encre, fond);
        dc.clear();
        var l = dc.getWidth();
        var h = dc.getHeight();

        // Placé dans une case partagée, le champ se réduit à un chiffre.
        if (h < System.getDeviceSettings().screenHeight * 3 / 4) {
            dc.drawText(l / 2, h / 2, Graphics.FONT_NUMBER_MILD, enTexte(allure(_vitesse)),
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }

        var centre = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var petit = Graphics.FONT_XTINY;

        // En-tête : durée du tour, puis allure instantanée et moyenne.
        dc.drawText(l / 2, h * 8 / 100, petit, duree(_dureeTour / 1000), centre);
        var allureInst = enTexte(allure(_vitesse));
        var allureMoy = enTexte(allure(_vitesseTour));
        // À partir de 10:00, deux grands nombres ne tiennent plus côte à côte.
        var police = allureInst.length() > 4 || allureMoy.length() > 4
            ? Graphics.FONT_MEDIUM : Graphics.FONT_NUMBER_MILD;
        dc.setColor(bleu, Graphics.COLOR_TRANSPARENT);
        dc.drawText(l * 31 / 100, h * 17 / 100, petit, _texteAllure, centre);
        dc.drawText(l * 31 / 100, h * 28 / 100, police, allureInst, centre);
        dc.setColor(orange, Graphics.COLOR_TRANSPARENT);
        dc.drawText(l * 69 / 100, h * 17 / 100, petit, _texteMoyenne, centre);
        dc.drawText(l * 69 / 100, h * 28 / 100, police, allureMoy, centre);

        // Cadre du graphique.
        var gx = l * 20 / 100;
        var gl = l * 70 / 100;
        var gy = h * 38 / 100;
        var gh = h * 42 / 100;

        var bornes = echelle();
        var rapide = bornes[0];
        var parSeconde = gh / (bornes[1] - rapide);

        var cible = _cible;
        if (cible != null) {
            var haut = borner(gy + (allure(cible[1]) - rapide) * parSeconde, gy, gy + gh);
            var bas = borner(gy + (allure(cible[0]) - rapide) * parSeconde, gy, gy + gh);
            dc.setColor(vert, Graphics.COLOR_TRANSPARENT);
            dc.fillRectangle(gx, haut, gl, bas - haut < 2 ? 2 : bas - haut);
            dc.setColor(encre, Graphics.COLOR_TRANSPARENT);
            dc.drawText(l / 2, h * 91 / 100, petit,
                enTexte(allure(cible[1])) + "-" + enTexte(allure(cible[0])), centre);
        }

        // Repères horizontaux aux deux quarts, là où l'écran rond est large.
        for (var q = 1; q <= 3; q += 2) {
            var y = gy + gh * q / 4;
            dc.setColor(gris, Graphics.COLOR_TRANSPARENT);
            for (var x = gx; x < gx + gl; x += 8) {
                dc.drawPoint(x, y);
            }
            dc.drawText(gx - 3, y, petit, enTexte(rapide + (bornes[1] - rapide) * q / 4),
                Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        dc.setColor(gris, Graphics.COLOR_TRANSPARENT);
        dc.drawLine(gx, gy + gh, gx + gl, gy + gh);

        // Le tour entier tient toujours dans la largeur du cadre.
        var fenetre = _histo.nombre * _histo.pas;
        if (fenetre < FENETRE_MIN) {
            fenetre = FENETRE_MIN;
        }
        var parPoint = gl.toFloat() * _histo.pas / fenetre;
        dc.setPenWidth(1);
        tracer(dc, _histo.instant, bleu, gx, parPoint, gy, gh, rapide, parSeconde);
        dc.setPenWidth(2);
        tracer(dc, _histo.moyenne, orange, gx, parPoint, gy, gh, rapide, parSeconde);
        dc.setPenWidth(1);

        dc.setColor(gris, Graphics.COLOR_TRANSPARENT);
        dc.drawText(gx + gl / 2, h * 84 / 100, petit, duree(fenetre / 2), centre);
    }

    private function tracer(dc as Graphics.Dc, vitesses as Array<Float>, couleur as Number,
                            gx as Number, parPoint as Float, gy as Number, gh as Number,
                            rapide as Float, parSeconde as Float) as Void {
        dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
        var bas = gy + gh;
        var xAvant = 0;
        var yAvant = 0;
        var n = _histo.nombre;
        for (var i = 0; i < n; i++) {
            var v = vitesses[i];
            // Calcul en ligne : cette boucle tourne jusqu'à 720 fois par seconde.
            var y = bas;
            if (v > VITESSE_MIN) {
                y = (gy + (_unite / v - rapide) * parSeconde).toNumber();
                if (y < gy) {
                    y = gy;
                } else if (y > bas) {
                    y = bas;
                }
            }
            var x = (gx + (i + 1) * parPoint).toNumber();
            if (i > 0) {
                dc.drawLine(xAvant, yAvant, x, y);
            }
            xAvant = x;
            yAvant = y;
        }
    }

    //! Bornes [rapide, lente] de l'axe des allures, en secondes par unité.
    //! Arrêts, mise en allure et pics GPS sont écrêtés, sans écraser la courbe.
    private function echelle() as [Float, Float] {
        var reference = _vitesseTour > VITESSE_MIN ? allure(_vitesseTour) : 360.0f;
        var min = reference;
        var max = reference;
        var plancher = reference * 0.6f;
        var plafond = reference * 2.0f;
        var debut = 0;
        if (_histo.nombre * _histo.pas > 2 * LANCEMENT) {
            debut = LANCEMENT / _histo.pas + 1;
        }
        for (var i = debut; i < _histo.nombre; i++) {
            var v = _histo.instant[i];
            if (v <= VITESSE_MIN) {
                continue;
            }
            var a = _unite / v;
            if (a < min) { min = a; }
            if (a > max) { max = a; }
        }
        if (min < plancher) { min = plancher; }
        if (max > plafond) { max = plafond; }

        // La bande cible reste toujours visible.
        var cible = _cible;
        if (cible != null) {
            if (allure(cible[1]) < min) { min = allure(cible[1]); }
            if (allure(cible[0]) > max) { max = allure(cible[0]); }
        }
        if (max - min < ETENDUE_MIN) {
            var milieu = (max + min) / 2;
            min = milieu - ETENDUE_MIN / 2;
            max = milieu + ETENDUE_MIN / 2;
        }
        // Arrondi à 20 s : l'échelle ne tremble pas à chaque seconde, et les
        // repères placés aux quarts tombent sur des multiples de 5 s.
        min = ((min / 20).toNumber() * 20).toFloat();
        max = (((max / 20).toNumber() + 1) * 20).toFloat();
        return [min, max];
    }

    // ----- Conversions

    //! Allure en secondes par unité ; 0 à l'arrêt.
    private function allure(vitesse as Float) as Float {
        return vitesse > VITESSE_MIN ? _unite / vitesse : 0.0f;
    }

    private function enTexte(secondes as Float) as String {
        if (secondes <= 0) {
            return "--:--";
        }
        return duree((secondes + 0.5f).toNumber());
    }

    private function duree(secondes as Number) as String {
        if (secondes >= 3600) {
            return (secondes / 3600).toString() + ":" + (secondes / 60 % 60).format("%02d")
                + ":" + (secondes % 60).format("%02d");
        }
        return (secondes / 60).toString() + ":" + (secondes % 60).format("%02d");
    }

    private function borner(y as Float, min as Number, max as Number) as Number {
        if (y < min) {
            return min;
        }
        return y > max ? max : y.toNumber();
    }
}
