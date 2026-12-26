import Toybox.Lang;

//! Historique du tour en taille fixe, quelle que soit la durée du tour.
//! Une fois plein, les points voisins sont fusionnés deux à deux : la courbe
//! se « dézoome » et chaque point couvre deux fois plus de secondes.
//! On garde des vitesses (m/s), et non des allures : la moyenne de vitesses
//! sur des durées égales est exacte, celle d'allures ne l'est pas.
class Historique {
    const CAPACITE = 360;

    var instant as Array<Float>;
    var moyenne as Array<Float>;
    var nombre as Number = 0;
    //! Secondes représentées par un point.
    var pas as Number = 1;

    private var _somme as Float = 0.0f;
    private var _enAttente as Number = 0;

    function initialize() {
        instant = new Array<Float>[CAPACITE];
        moyenne = new Array<Float>[CAPACITE];
        vider();
    }

    function vider() as Void {
        nombre = 0;
        pas = 1;
        _somme = 0.0f;
        _enAttente = 0;
    }

    //! À appeler une fois par seconde d'activité.
    function ajouter(vitesse as Float, vitesseMoyenne as Float) as Void {
        _somme += vitesse;
        _enAttente++;
        if (_enAttente < pas) {
            return;
        }
        if (nombre == CAPACITE) {
            compacter();
            // Le point en cours ne couvre plus que la moitié du nouveau pas.
            if (_enAttente < pas) {
                return;
            }
        }
        instant[nombre] = _somme / _enAttente;
        moyenne[nombre] = vitesseMoyenne;
        nombre++;
        _somme = 0.0f;
        _enAttente = 0;
    }

    private function compacter() as Void {
        var moitie = CAPACITE / 2;
        for (var i = 0; i < moitie; i++) {
            instant[i] = (instant[2 * i] + instant[2 * i + 1]) / 2;
            moyenne[i] = moyenne[2 * i + 1];
        }
        nombre = moitie;
        pas *= 2;
    }
}
