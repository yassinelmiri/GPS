# GPS


## Modules déjà amorcés sur la branche `new`
- Landing page responsive FleetPilot et tableau de bord d'aperçu.
- Page de connexion Supabase email/mot de passe et middleware de protection des routes dashboard.
- Migrations PostgreSQL multi-tenant : entreprises, membres, rôles, véhicules, conducteurs, équipements GPS, positions, trajets, zones, alertes, notifications, maintenance, abonnements, paiements, factures et audit.
- RLS activée sur les tables métier avec politiques d'isolation par entreprise.

## À terminer avant production
Les écrans CRUD complets, l'espace Super Admin, les formulaires publics persistés, la connexion de vrais fournisseurs GPS, les cartes Leaflet interactives, les exports, la facturation et les tests automatisés ne sont pas encore implémentés. Le dashboard reste un aperçu de démonstration. Ne pas déployer en production avant d'avoir configuré Supabase, testé les politiques RLS et validé le middleware et les migrations.


## Création du compte administrateur initial

Le compte administrateur initial est créé par un script sécurisé, jamais avec un mot de passe écrit dans Git.

1. Configurez `NEXT_PUBLIC_SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` dans un environnement privé.
2. Définissez `ADMIN_EMAIL` et `ADMIN_PASSWORD` (12 caractères minimum) dans cet environnement.
3. Exécutez `npm run admin:bootstrap` une seule fois ou à nouveau pour réinitialiser le mot de passe et synchroniser le rôle.
4. Connectez-vous depuis `/login`.

**Important :** ne mettez jamais `SUPABASE_SERVICE_ROLE_KEY` ni `ADMIN_PASSWORD` dans une variable `NEXT_PUBLIC_*`, dans le code source ou dans Git. Le script crée ou met à jour l'utilisateur Supabase Auth, son profil et son adhésion avec le rôle `super_admin`. Les autorisations globales sur toutes les entreprises doivent encore être appliquées explicitement dans les politiques RLS avant une mise en production.
