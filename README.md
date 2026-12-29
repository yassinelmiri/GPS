# GPS


## Modules déjà amorcés sur la branche `new`
- Landing page responsive FleetPilot et tableau de bord d'aperçu.
- Page de connexion Supabase email/mot de passe et middleware de protection des routes dashboard.
- Migrations PostgreSQL multi-tenant : entreprises, membres, rôles, véhicules, conducteurs, équipements GPS, positions, trajets, zones, alertes, notifications, maintenance, abonnements, paiements, factures et audit.
- RLS activée sur les tables métier avec politiques d'isolation par entreprise.

## À terminer avant production
Les écrans CRUD complets, l'espace Super Admin, les formulaires publics persistés, la connexion de vrais fournisseurs GPS, les cartes Leaflet interactives, les exports, la facturation et les tests automatisés ne sont pas encore implémentés. Le dashboard reste un aperçu de démonstration. Ne pas déployer en production avant d'avoir configuré Supabase, testé les politiques RLS et validé le middleware et les migrations.
