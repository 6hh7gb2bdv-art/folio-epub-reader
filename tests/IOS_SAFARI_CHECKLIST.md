# Safari iOS — contrôle manuel avant validation finale

Ce contrôle doit être exécuté sur un iPhone réel dans Safari (et dans la PWA si elle est installée). Les tests Node ne remplacent pas ce contrôle WebKit/iOS.

## Jeu d'essai
- Importer un EPUB volumineux comportant au moins 2 000 passages (le livre du test précédent en comportait 2 278).
- Noter un passage visible au milieu du livre avant de commencer.

## Défilement et ancrage
- [ ] Faire défiler vers le bas de façon continue pendant 60 secondes.
- [ ] Faire défiler rapidement vers le bas, puis immédiatement vers le haut.
- [ ] Répéter avec des passages très courts, très longs, des titres et des paragraphes contenant des retours à la ligne.
- [ ] Vérifier qu'aucun passage ne saute, ne revient en arrière ou ne se superpose.
- [ ] Vérifier que le texte visible reste au même endroit lorsque les nouvelles mesures de hauteur sont appliquées.
- [ ] Faire défiler jusqu'à la fin et vérifier l'accès à la fiche de lecture.

## Interactions
- [ ] Aimer puis retirer le like d'un passage.
- [ ] Sélectionner une phrase puis un passage sur plusieurs lignes, et enregistrer le surlignage.
- [ ] Vérifier que le menu de surlignage reste près de la sélection et ne masque pas le texte.
- [ ] Retirer un surlignage et vérifier que le texte ne saute pas.
- [ ] Partager une citation et vérifier l'ouverture de la feuille de partage iOS.
- [ ] Vérifier les citations et likes dans « Enregistrés ».

## Reprise
- [ ] Lire un passage au milieu du livre, fermer l'onglet puis rouvrir l'application.
- [ ] Vérifier la reprise au même passage et approximativement au même décalage vertical.
- [ ] Refaire le test après rotation de l'écran.
- [ ] Ouvrir puis fermer le clavier pendant l'édition de la fiche de lecture, sans perdre les champs saisis.

## Résultat
Date / version :
Appareil et version iOS :
Navigateur :
Résultat :
Anomalies :
