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


## Gestion du parc et ingestion GPS

- `/dashboard/vehicles` : CRUD des véhicules (immatriculation, marque, modèle, catégorie, statut).
- `/dashboard/drivers` : CRUD des conducteurs (nom, téléphone, e-mail, permis).
- `/dashboard/gps-devices` : provisionnement des appareils GPS, génération d'un token individuel et affectation à un véhicule.
- `POST /api/gps/ingest` : réception de positions GPS JSON authentifiées par le token individuel de l'appareil.
- Les migrations `0003_gps_device_security.sql` et `0004_role_permissions.sql` doivent être appliquées après les migrations précédentes.

### Payload GPS accepté

L'appareil ou sa passerelle envoie une requête HTTPS avec `Authorization: Bearer <device_token>` et un corps JSON :

```json
{
  "imei": "123456789012345",
  "latitude": 33.5731,
  "longitude": -7.5898,
  "speed_kmh": 42.5,
  "heading": 180,
  "recorded_at": "2026-12-29T09:00:00Z"
}
```

Le serveur vérifie le hash du token associé à l'IMEI, retrouve le véhicule affecté, enregistre une position `live`, actualise le statut et l'heure du dernier signal. Le token brut n'est affiché qu'une seule fois lors de la création de l'appareil.

**Limite importante :** ce endpoint est une API d'ingestion JSON HTTPS, pas un serveur TCP/UDP de protocoles GPS. Les traceurs GT06, Teltonika, Queclink et autres nécessitent un adaptateur/proxy fournisseur qui décode leurs trames et les transmet à ce endpoint. La carte Live et le flux temps réel côté navigateur restent à finaliser.

- `/dashboard/map` : carte Leaflet actualisée toutes les 15 secondes avec les dernières positions `live` de chaque véhicule.
- `GET /api/gps/positions` : renvoie la dernière position connue par véhicule pour l'entreprise connectée.
