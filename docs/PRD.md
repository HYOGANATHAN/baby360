# Baby 360 — besoin produit (PRD)

Rédigé à partir du cahier des charges « PROJET : BABY 360 — MVP APPLICATION WEB » (décembre 2026).

## Problème

Les jeunes parents jonglent entre plusieurs outils : une application de suivi (biberons, sommeil, couches), des notes pour la santé, des comparateurs de prix, des listes de courses, un tableur de budget. Les informations sont dispersées, mal partagées entre les deux parents, et les achats récurrents (couches, lait) se font souvent dans l'urgence et au mauvais prix.

## Cible

Parents d'un nourrisson en France, avec un deuxième parent qui partage le suivi. Usage surtout sur téléphone, souvent d'une main, de nuit.

## Promesse

Une seule application, gratuite, en français et en euros, qui réunit :

1. le **quotidien de bébé** (saisie en un geste, chronomètres, historique, statistiques) ;
2. les **achats** (prix réel par couche, comparateur d'équipements, promotions, stocks qui se mettent à jour seuls, budget) ;
3. l'**organisation familiale** (calendrier, rappels, tâches, foyer partagé à deux parents).

## Modules (12)

| # | Module | Valeur |
| --- | --- | --- |
| 1 | Authentification et profil bébé | Compte, foyer, second parent invité |
| 2 | Tableau de bord | Dernier repas, sommeil, couches, alertes de stock, rendez-vous |
| 3 | Suivi quotidien | Biberon, tétée (chronomètre gauche/droite), tirage, sommeil, couche, bain, température, diversification, médicament, note |
| 4 | Statistiques | Jour, semaine, mois ; courbes de croissance |
| 5 | Santé et documents | Vaccins, traitements, allergies, documents (fictifs) |
| 6 | Comparateur de couches | Prix par couche, livraison incluse, par taille |
| 7 | Comparateur d'équipements | Poussettes, sièges auto, etc. ; critères de sécurité |
| 8 | Promotions | Offres en cours, expiration automatique |
| 9 | Stocks | Déduction automatique à chaque change, autonomie en jours |
| 10 | Budget | Dépenses, budget mensuel, économies réelles |
| 11 | Calendrier et famille | Rendez-vous, rappels, tâches partagées |
| 12 | Administration | Catalogue produits, enseignes, promotions |

## Exigences transverses

- **Sécurité** : isolation stricte entre foyers (RLS), aucun secret dans le code, rôle admin vérifié côté serveur, journal d'audit.
- **Données** : aucune donnée médicale réelle dans les jeux de test ; données de démonstration marquées comme telles.
- **Accessibilité** : contrastes AA, cibles tactiles ≥ 44 px, navigation au clavier, libellés explicites.
- **Design** : palette sauge #87B5A2, blanc cassé #FAF9F6, bleu #DCEAF7, rose #F5DCE5, lavande #E7DFF5, beige #F3E9D7, texte #263238.
- **Gratuité** : aucun service payant sans accord.

## Hors périmètre du MVP

Application mobile native, paiement, conseils médicaux, scraping automatique des prix, plusieurs foyers par compte, plus de deux parents.

## Indicateurs de réussite (à mesurer après lancement)

Saisie d'un biberon en moins de 5 secondes ; deux parents actifs par foyer ; aucune rupture de couches non signalée.
