# Cadence — Habitudes, Pomodoro & Calendrier

Application web progressive (PWA) hors ligne installable sur **téléphone (iPhone & Android)** et **ordinateur** :

- **Suivi d’habitudes** : catégories, objectifs hebdomadaires, séries actives, matrice des 7 derniers jours.
- **Minuteur Pomodoro** : modes Focus / Pause courte / Pause longue, durées personnalisables, carillon audio discret, récupération automatique d’une séance en cours si vous fermez l’onglet ou verrouillez votre téléphone, et **historique complet** consultable et filtrable.
- **Graphiques interactifs** : courbe combinée Habitudes + Pomodoro (7 / 14 / 30 jours), assiduité par habitude, répartition du focus par catégorie et carte de chaleur sur 30 jours.
- **Calendrier d’organisation** : grille mensuelle, tâches prioritaires, notes, validation rétroactive des habitudes et ajout de séances Pomodoro par date.
- **Thèmes** : Automatique (suit le système), Clair et Sombre.

## Installer sur vos appareils

- **iPhone (Safari)** : ouvrez le lien → bouton **Partager** → **Sur l’écran d’accueil**.
- **Android (Chrome)** : ouvrez le lien → menu **⋮** → **Installer l’application** (ou utilisez le bouton **Installer** en haut de Cadence).
- **Ordinateur (Chrome / Edge)** : cliquez sur l’icône d’installation dans la barre d’adresse.

## Mémoire des sessions & sauvegardes

- **Sauvegarde locale renforcée** : vos données sont enregistrées automatiquement dans `localStorage` **et** dans `IndexedDB` (avec demande de stockage persistant), et fonctionnent hors ligne grâce au Service Worker (`sw.js`).
- **Transfert entre appareils** : dans **Réglages → Sauvegarde locale & transfert**, utilisez **Exporter JSON** puis **Importer JSON** (**Fusionner** ou **Remplacer**).
- **Synchronisation Cloud temps réel (optionnelle via Firebase Firestore)** :
  1. Créez un projet gratuit sur la console Firebase et activez **Cloud Firestore**.
  2. Ajoutez une application Web pour obtenir la configuration JSON (`apiKey`, `authDomain`, `projectId`…).
  3. Dans **Cadence → Réglages → Synchronisation Cloud**, choisissez un **identifiant de synchronisation** et collez la configuration JSON sur votre téléphone et sur votre ordinateur.

> **Sécurité Firestore** : configurez vos règles Firestore pour restreindre l’accès à votre collection `cadence_sync` avant tout usage sensible ou ajoutez Firebase Authentication si vous souhaitez un accès par compte.
