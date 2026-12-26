# Allure du tour

Champ de données Connect IQ plein écran pour fēnix 6 Pro, 6S Pro et 6X Pro.

- Bleu, trait fin : allure instantanée lissée sur 3 s.
- Orange : allure moyenne du tour.
- Vert : bande cible de l'étape d'entraînement en cours, s'il y en a une.
- Le graphique contient toujours tout le tour ; il repart de zéro à chaque tour,
  manuel ou automatique, et à chaque étape d'entraînement.

## Installer

1. Brancher la montre en USB, copier `AllureTour.prg` dans `GARMIN/APPS`, débrancher.
2. Sur la montre : réglages de l'activité Course (puis Trail) > Écrans de données >
   Ajouter > disposition à 1 champ > Connect IQ > Allure du tour.

## Compiler

Avec le SDK Connect IQ, le profil de la montre et une clé de développeur
(à ne jamais déposer dans ce dépôt public) :

    monkeyc -f monkey.jungle -d fenix6pro -y cle.der -o bin/AllureTour.prg -r -w
