import { NextResponse } from "next/server";
import { getCurrentCompany } from "@/lib/supabase/company";
import { hasModuleAccess } from "@/lib/permissions";

const DAY = 24 * 60 * 60 * 1000;
const money = (value: number) => Math.round(value * 100) / 100;

export async function GET(request: Request) {
  try {
    const { supabase, user, companyId, role } = await getCurrentCompany();
    if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    if (!companyId || !(await hasModuleAccess(supabase, user.id, companyId, role, "dashboard", false))) {
      return NextResponse.json({ error: "Accès au Dashboard non autorisé." }, { status: 403 });
    }

    const url = new URL(request.url);
    const periodDays = url.searchParams.get("period") === "90" ? 90 : 30;
    const now = new Date();
    const since = new Date(now.getTime() - periodDays * DAY).toISOString();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();

    const [vehiclesResult, driversResult, fuelResult, tripsResult, alertsResult, maintenanceResult] = await Promise.all([
      supabase.from("vehicles").select("id,registration,make,model,assigned_driver_id,status").eq("company_id", companyId),
      supabase.from("drivers").select("id,full_name").eq("company_id", companyId),
      supabase.from("fuel_logs").select("vehicle_id,logged_at,liters,price_per_liter,total_cost,odometer_km").eq("company_id", companyId).gte("logged_at", sixMonthsAgo).order("logged_at", { ascending: true }).limit(10000),
      supabase.from("trips").select("vehicle_id,started_at,ended_at,distance_km").eq("company_id", companyId).gte("started_at", since).order("started_at", { ascending: false }).limit(10000),
      supabase.from("alerts").select("vehicle_id,kind,created_at").eq("company_id", companyId).gte("created_at", since).in("kind", ["overspeed", "harsh_braking", "harsh_acceleration", "harsh_cornering"]).order("created_at", { ascending: false }).limit(10000),
      supabase.from("maintenance_records").select("vehicle_id,kind,due_at,cost,completed_at,created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(5000),
    ]);
    for (const result of [vehiclesResult, driversResult, fuelResult, tripsResult, alertsResult, maintenanceResult]) {
      if (result.error) throw result.error;
    }

    const vehicles = vehiclesResult.data ?? [];
    const drivers = driversResult.data ?? [];
    const fuel = fuelResult.data ?? [];
    const trips = tripsResult.data ?? [];
    const alerts = alertsResult.data ?? [];
    const maintenance = maintenanceResult.data ?? [];
    const insights: Array<{ id: string; category: string; title: string; description: string; recommendation: string; severity: "critical" | "warning" | "info" | "success"; metric?: string; vehicle?: string }> = [];

    const consumption = vehicles.map(vehicle => {
      const rows = fuel.filter(row => row.vehicle_id === vehicle.id && row.odometer_km != null)
        .sort((a, b) => new Date(a.logged_at).getTime() - new Date(b.logged_at).getTime());
      let liters = 0, distance = 0;
      for (let i = 1; i < rows.length; i++) {
        const km = Number(rows[i].odometer_km) - Number(rows[i - 1].odometer_km);
        if (km > 0 && km < 100000) {
          distance += km;
          liters += Number(rows[i].liters ?? 0);
        }
      }
      return { vehicle_id: vehicle.id, registration: vehicle.registration, liters, distance_km: distance, l_per_100km: distance > 0 ? liters / distance * 100 : null, refuels: rows.length };
    }).filter(item => item.l_per_100km != null && item.distance_km >= 30)
      .sort((a, b) => Number(b.l_per_100km) - Number(a.l_per_100km));

    if (consumption.length) {
      const top = consumption[0];
      insights.push({
        id: "fuel-top", category: "fuel", title: "Véhicule le plus consommateur",
        description: top.registration + " affiche " + Number(top.l_per_100km).toFixed(1) + " L/100 km sur " + Math.round(top.distance_km) + " km analysés.",
        recommendation: "Comparez son itinéraire, sa charge, son style de conduite et la pression des pneus. Vérifiez aussi les relevés de ravitaillement.",
        severity: Number(top.l_per_100km) > 15 ? "warning" : "info", metric: Number(top.l_per_100km).toFixed(1) + " L/100 km", vehicle: top.registration,
      });
    } else {
      insights.push({ id: "fuel-data", category: "fuel", title: "Données carburant insuffisantes", description: "Impossible de classer les véhicules sans au moins deux ravitaillements avec kilométrage valide.", recommendation: "Saisissez les litres et le kilométrage à chaque plein, ou activez les relevés carburant du tracker.", severity: "info" });
    }

    const recentTrips = trips.filter(t => new Date(t.started_at).getTime() >= now.getTime() - 30 * DAY);
    const usage = vehicles.map(vehicle => {
      const rows = recentTrips.filter(t => t.vehicle_id === vehicle.id);
      const distance = rows.reduce((sum, t) => sum + Number(t.distance_km ?? 0), 0);
      const first = rows.length ? Math.min(...rows.map(t => new Date(t.started_at).getTime())) : now.getTime();
      const days = Math.max(1, Math.min(30, Math.ceil((now.getTime() - first) / DAY)));
      return { vehicle, trips: rows.length, distance, daily: distance / days };
    }).filter(item => item.trips > 0);
    const dailyValues = usage.map(item => item.daily).sort((a, b) => a - b);
    const medianDaily = dailyValues.length ? dailyValues[Math.floor(dailyValues.length / 2)] : 0;
    const averageTrips = usage.length ? usage.reduce((sum, item) => sum + item.trips, 0) / usage.length : 0;
    const abnormal = usage.filter(item => (medianDaily > 0 && item.daily > medianDaily * 2.2) || (averageTrips > 0 && item.trips > averageTrips * 3));
    for (const item of abnormal.slice(0, 5)) {
      insights.push({ id: "usage-" + item.vehicle.id, category: "usage", title: "Utilisation inhabituelle détectée", description: item.vehicle.registration + " a effectué " + item.trips + " trajet(s) et environ " + Math.round(item.daily) + " km/jour, au-dessus du rythme habituel de la flotte.", recommendation: "Vérifiez l'affectation, les trajets non planifiés et l'utilisation en dehors des horaires autorisés.", severity: "warning", metric: Math.round(item.daily) + " km/jour", vehicle: item.vehicle.registration });
    }
    if (!abnormal.length) insights.push({ id: "usage-normal", category: "usage", title: "Aucune anomalie d'utilisation majeure", description: "Les trajets disponibles ne montrent pas de véhicule nettement au-dessus du rythme de la flotte.", recommendation: "Continuez à suivre les kilomètres et les trajets pour renforcer la comparaison.", severity: "success" });

    const vehicleById = new Map(vehicles.map(v => [v.id, v]));
    const speedingByVehicle = new Map<string, number>();
    for (const alert of alerts) if (alert.kind === "overspeed" && alert.vehicle_id) speedingByVehicle.set(alert.vehicle_id, (speedingByVehicle.get(alert.vehicle_id) ?? 0) + 1);
    const speedingDrivers = drivers.map(driver => {
      const assigned = vehicles.filter(v => v.assigned_driver_id === driver.id);
      const count = assigned.reduce((sum, vehicle) => sum + (speedingByVehicle.get(vehicle.id) ?? 0), 0);
      return { id: driver.id, name: driver.full_name, count, vehicles: assigned.map(v => v.registration) };
    }).filter(driver => driver.count > 0).sort((a, b) => b.count - a.count);
    if (speedingDrivers.length) {
      const top = speedingDrivers[0];
      insights.push({ id: "speeding-top", category: "drivers", title: "Conducteur avec le plus d'excès de vitesse", description: top.name + " est associé à " + top.count + " alerte(s) de vitesse sur " + periodDays + " jours" + (top.vehicles.length ? " · " + top.vehicles.join(", ") : "") + ".", recommendation: "Organisez un rappel des règles de conduite et analysez les zones et heures où les alertes se répètent.", severity: top.count >= 5 ? "critical" : "warning", metric: top.count + " alertes" });
    } else {
      insights.push({ id: "speeding-none", category: "drivers", title: "Aucune alerte de vitesse enregistrée", description: "Aucun excès de vitesse n'est enregistré sur " + periodDays + " jours pour les conducteurs affectés.", recommendation: "Vérifiez que les seuils de vitesse et les alertes GPS sont correctement configurés.", severity: "success" });
    }

    const maintenanceByVehicle = vehicles.map(vehicle => {
      const records = maintenance.filter(row => row.vehicle_id === vehicle.id);
      const upcoming = records.filter(row => !row.completed_at && row.due_at).sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)))[0];
      const completed = records.filter(row => row.completed_at).sort((a, b) => new Date(a.completed_at!).getTime() - new Date(b.completed_at!).getTime());
      const sameKind = upcoming ? completed.filter(row => row.kind.toLowerCase() === upcoming.kind.toLowerCase()) : completed;
      let projectedDate: string | null = upcoming?.due_at ?? null;
      let basis = upcoming ? "échéance déjà planifiée" : "";
      if (!projectedDate && sameKind.length >= 2) {
        const gaps = sameKind.slice(1).map((row, index) => new Date(row.completed_at!).getTime() - new Date(sameKind[index].completed_at!).getTime()).filter(gap => gap > 15 * DAY && gap < 730 * DAY).sort((a, b) => a - b);
        if (gaps.length) {
          const interval = gaps[Math.floor(gaps.length / 2)];
          projectedDate = new Date(new Date(sameKind[sameKind.length - 1].completed_at!).getTime() + interval).toISOString().slice(0, 10);
          basis = "intervalle médian des interventions précédentes";
        }
      }
      return { vehicle, projectedDate, basis, upcoming };
    }).filter(item => item.projectedDate).sort((a, b) => String(a.projectedDate).localeCompare(String(b.projectedDate)));
    for (const item of maintenanceByVehicle.slice(0, 6)) {
      const overdue = String(item.projectedDate) < now.toISOString().slice(0, 10);
      insights.push({ id: "maintenance-" + item.vehicle.id, category: "maintenance", title: overdue ? "Échéance de maintenance dépassée" : "Prochaine maintenance à prévoir", description: item.vehicle.registration + " · " + (item.upcoming?.kind ?? "Intervention récurrente") + " · " + new Date(String(item.projectedDate) + "T12:00:00").toLocaleDateString("fr-FR") + " (" + item.basis + ").", recommendation: "Planifiez le contrôle et confirmez l'échéance avec le kilométrage constructeur ou le carnet d'entretien.", severity: overdue ? "critical" : "info", metric: new Date(String(item.projectedDate) + "T12:00:00").toLocaleDateString("fr-FR"), vehicle: item.vehicle.registration });
    }
    if (!maintenanceByVehicle.length) insights.push({ id: "maintenance-data", category: "maintenance", title: "Prévision de maintenance limitée", description: "Aucune échéance ou répétition historique suffisante n'a été trouvée pour calculer une date fiable.", recommendation: "Enregistrez les interventions avec leur date et leur type pour permettre une projection basée sur l'historique.", severity: "info" });

    const monthMap = new Map<string, { fuel: number; maintenance: number }>();
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      monthMap.set(date.toISOString().slice(0, 7), { fuel: 0, maintenance: 0 });
    }
    for (const row of fuel) {
      const key = row.logged_at.slice(0, 7), month = monthMap.get(key);
      if (month) month.fuel += Number(row.total_cost ?? (Number(row.liters) * Number(row.price_per_liter ?? 0)));
    }
    for (const row of maintenance) {
      const key = String(row.completed_at ?? row.created_at).slice(0, 7), month = monthMap.get(key);
      if (month && row.cost != null) month.maintenance += Number(row.cost);
    }
    const monthlyCosts = Array.from(monthMap.entries()).map(([month, values]) => ({ month, fuel: money(values.fuel), maintenance: money(values.maintenance), total: money(values.fuel + values.maintenance) }));
    const currentMonth = monthlyCosts[monthlyCosts.length - 1];
    const previousMonth = monthlyCosts[monthlyCosts.length - 2];
    const delta = previousMonth && previousMonth.total > 0 ? (currentMonth.total - previousMonth.total) / previousMonth.total * 100 : null;
    insights.push({ id: "costs-monthly", category: "costs", title: "Analyse des dépenses mensuelles", description: "Dépenses suivies ce mois : " + currentMonth.total.toFixed(2) + " · carburant " + currentMonth.fuel.toFixed(2) + " · maintenance " + currentMonth.maintenance.toFixed(2) + (delta == null ? "" : " · " + (delta >= 0 ? "+" : "") + delta.toFixed(1) + " % vs mois précédent") + ".", recommendation: "Centralisez aussi les autres charges (assurance, péages, réparations externes) pour obtenir un coût total de flotte complet.", severity: delta != null && delta > 20 ? "warning" : "info", metric: currentMonth.total.toFixed(2) });

    const recommendations: string[] = [];
    if (consumption.length && Number(consumption[0].l_per_100km) > 12) recommendations.push("Auditer " + consumption[0].registration + " : sa consommation calculée est élevée (" + Number(consumption[0].l_per_100km).toFixed(1) + " L/100 km).");
    if (speedingDrivers.length) recommendations.push("Former " + speedingDrivers[0].name + " à l'éco-conduite et à la vitesse : " + speedingDrivers[0].count + " alerte(s) enregistrée(s).");
    if (abnormal.length) recommendations.push("Contrôler les affectations et trajets de " + abnormal.length + " véhicule(s) dont l'utilisation dépasse le rythme habituel.");
    if (maintenanceByVehicle.some(item => String(item.projectedDate) < now.toISOString().slice(0, 10))) recommendations.push("Traiter en priorité les échéances de maintenance dépassées pour éviter les immobilisations coûteuses.");
    recommendations.push("Comparer chaque mois les dépenses carburant par kilomètre et privilégier les itinéraires les plus courts et fluides.");
    if (!fuel.some(row => row.total_cost != null || row.price_per_liter != null)) recommendations.push("Renseigner le prix des pleins pour fiabiliser l'analyse des coûts carburant.");

    return NextResponse.json({
      generated_at: now.toISOString(), period_days: periodDays,
      summary: { vehicles: vehicles.length, trips: trips.length, fuel_logs: fuel.length, speeding_alerts: alerts.filter(a => a.kind === "overspeed").length },
      consumption, speeding_drivers: speedingDrivers, monthly_costs: monthlyCosts, insights, recommendations,
      limitations: ["La consommation nécessite des pleins avec kilométrage valide.", "Les coûts affichés couvrent uniquement le carburant et la maintenance saisis.", "Les dates de maintenance projetées sont indicatives et dépendent de l'historique disponible.", "L'analyse d'utilisation compare les trajets enregistrés dans la flotte, pas un modèle prédictif externe."],
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur d'analyse IA." }, { status: 500 });
  }
}
