# Baby 360 — périmètre du MVP

## Inclus

- **Comptes** : e-mail + mot de passe (Supabase Auth), confirmation par e-mail, réinitialisation.
- **Foyer** : un foyer par compte, jusqu'à 8 membres (papa, maman, autres proches) avec des droits on/off par domaine, invitation par lien à usage unique valable 7 jours, liée à l'adresse e-mail invitée.
- **Bébé** : un ou plusieurs profils par foyer (prénom, date de naissance, mesures de naissance, photo privée).
- **Suivi** : 10 types d'activités avec validation des valeurs en base, saisie à la main (les chronomètres ne se lancent plus depuis la saisie ; ceux déjà lancés s'arrêtent depuis le bandeau), saisie hors-ligne rejouable sans doublon (`client_id`).
- **Croissance** : poids, taille, périmètre crânien.
- **Lait maternel** : stocks (réfrigérateur, congélateur), utilisation sans dépasser le restant.
- **Santé** : vaccins, traitements, allergies, notes ; documents PDF/images ≤ 10 Mo dans un espace privé du foyer.
- **Catalogue** : marques, enseignes, catégories, produits, offres ; prix unitaire et prix livré calculés par la base ; doublons refusés.
- **Promotions** : visibles uniquement entre leurs dates de début et de fin.
- **Stocks** : mouvements (initial, achat, consommation, ajustement) ; un change de couche déduit une unité, une seule fois ; modifier ou supprimer le change corrige le stock.
- **Budget** : dépenses par catégorie, budget mensuel, économies réelles saisies.
- **Famille** : calendrier, rappels, liste de courses, tâches assignées à un parent du foyer.
- **Admin** : gestion du catalogue réservée aux comptes `is_admin`.

## Exclu (après le MVP)

Notifications push, mode hors-ligne complet (PWA), import automatique des prix, export PDF, multi-foyers, internationalisation.

## Critère « terminé »

Une fonctionnalité n'est déclarée terminée que si ses tests essentiels passent (unitaires, sécurité en base, parcours navigateur) — voir [TASKS.md](TASKS.md).
