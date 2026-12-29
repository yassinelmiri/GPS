# FleetPilot GPS SaaS

Application SaaS de gestion de flotte développée avec Next.js, TypeScript, Tailwind CSS et Supabase.

## Modules disponibles sur la branche `new`

- Landing page responsive et authentification Supabase.
- Tableau de bord multi-entreprise avec indicateurs issus de Supabase et actualisation automatique.
- Gestion des véhicules et des conducteurs.
- Gestion des appareils GPS : provisionnement, token individuel à usage unique et affectation à un véhicule.
- Ingestion GPS sécurisée via `POST /api/gps/ingest` avec validation du token, IMEI et coordonnées.
- Carte GPS Live Leaflet : dernière position par véhicule, vitesse, horodatage et actualisation toutes les 15 secondes.
- Zones géographiques circulaires : création, affichage cartographique et alertes d'entrée/sortie déclenchées à la réception des positions.
- Historique des trajets.
- Alertes et maintenance.
- Rapports de flotte : filtres par période, distances et trajets par véhicule, alertes et export CSV compatible Excel.
- Gestion hiérarchique des équipes : le propriétaire invite les administrateurs ; chaque administrateur invite et gère ses agents.
- Permissions granulaires par module (lecture / gestion), appliquées dans l’interface et par les politiques RLS Supabase.
- Personnalisation du tableau de bord : titre et couleur principale par entreprise.
- Facturation : création des factures, client, devise EUR/MAD/USD, échéance, statuts, suivi des montants et export CSV.
- Base multi-tenant avec politiques RLS et contrôle des rôles.

## Configuration

Variables Vercel requises :

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (serveur uniquement)
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD` (12 caractères minimum pour le bootstrap)

Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` ou `ADMIN_PASSWORD` dans une variable `NEXT_PUBLIC_*`, dans le navigateur ou dans Git.

## Migrations Supabase

Appliquer dans l'ordre les fichiers du dossier `supabase/migrations` :

1. `0001_initial.sql`
2. `0002_platform_modules.sql`
3. `0003_gps_device_security.sql`
4. `0004_role_permissions.sql`
5. `0005_hierarchical_access_billing_branding.sql`
6. `0006_enforce_module_permissions.sql`
7. `0007_team_reporting_hierarchy.sql`

Le compte administrateur initial doit être créé via Supabase Admin API avec :

```bash
npm run admin:bootstrap
```

Ne pas créer ou modifier directement les comptes en insérant des lignes dans les tables internes `auth.users` ou `auth.identities`.

## Ingestion GPS

L'appareil ou une passerelle envoie une requête HTTPS avec `Authorization: Bearer <device_token>` et un corps JSON :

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

Le serveur vérifie le hash SHA-256 du token, retrouve l'appareil et le véhicule associé, enregistre la position, met à jour le statut et détecte les transitions des zones circulaires.

**Limite d'intégration matérielle :** l'endpoint accepte du JSON HTTPS. Les traceurs qui utilisent des protocoles TCP/UDP propriétaires (GT06, Teltonika, Queclink, etc.) nécessitent un serveur passerelle ou un adaptateur qui décode leurs trames et les transmet au format JSON accepté.

## Routes principales

- `/login`
- `/dashboard`
- `/dashboard/vehicles`
- `/dashboard/drivers`
- `/dashboard/gps-devices`
- `/dashboard/map`
- `/dashboard/geofences`
- `/dashboard/trips`
- `/dashboard/alerts`
- `/dashboard/maintenance`
- `/dashboard/reports`
- `/dashboard/team`
- `/dashboard/invoices`
- `/dashboard/appearance`

## Vérifications avant production

Exécuter `npm run typecheck` et `npm run build`, appliquer toutes les migrations, vérifier les politiques RLS pour chaque rôle et tester l'ingestion avec un appareil réel ou un simulateur. Le support TCP/UDP natif des traceurs, la génération de PDF de facture et les intégrations de paiement nécessitent encore leurs services dédiés. Les factures actuelles sont des enregistrements de gestion exportables en CSV ; elles ne déclenchent pas de paiement automatique.
