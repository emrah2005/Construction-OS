"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { AlertBanner, Button, Card, inputClass, labelClass } from "@/components/ui/primitives";
import { saveCompanyProfileAction, saveGeofenceAction } from "./actions";

interface CompanyProfile {
  id: string;
  name: string;
  legal_name?: string | null;
  tax_id?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
}

interface GeofenceSettings {
  geofence_enabled?: boolean | null;
  geofence_latitude?: number | null;
  geofence_longitude?: number | null;
  geofence_radius_m?: number | null;
}

export function SettingsClient({
  company,
  settings,
}: {
  company: CompanyProfile;
  settings: GeofenceSettings;
}) {
  const { locale } = usePreferences();
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [geoSaving, setGeoSaving] = useState(false);
  const [geoMessage, setGeoMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [geoEnabled, setGeoEnabled] = useState(Boolean(settings.geofence_enabled));
  const [geoLat, setGeoLat] = useState(settings.geofence_latitude?.toString() ?? "");
  const [geoLng, setGeoLng] = useState(settings.geofence_longitude?.toString() ?? "");
  const [geoRadius, setGeoRadius] = useState(settings.geofence_radius_m ?? 200);
  const [locating, setLocating] = useState(false);

  async function handleProfileSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    const form = new FormData(event.currentTarget);
    const res = await saveCompanyProfileAction({
      name: String(form.get("name") || "").trim(),
      legal_name: String(form.get("legal_name") || "").trim(),
      tax_id: String(form.get("tax_id") || "").trim(),
      address: String(form.get("address") || "").trim(),
      phone: String(form.get("phone") || "").trim(),
      email: String(form.get("email") || "").trim(),
      website: String(form.get("website") || "").trim(),
    });
    setProfileSaving(false);
    if (res.error) setProfileMessage({ type: "error", text: res.error });
    else setProfileMessage({ type: "success", text: locale === "mk" ? "Профилот е зачуван." : "Profile saved." });
  }

  async function handleGeofenceSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGeoSaving(true);
    setGeoMessage(null);
    const res = await saveGeofenceAction({
      geofence_enabled: geoEnabled,
      geofence_latitude: geoLat ? Number(geoLat) : undefined,
      geofence_longitude: geoLng ? Number(geoLng) : undefined,
      geofence_radius_m: Number(geoRadius),
    });
    setGeoSaving(false);
    if (res.error) setGeoMessage({ type: "error", text: res.error });
    else setGeoMessage({ type: "success", text: locale === "mk" ? "GPS поставките се зачувани." : "GPS settings saved." });
  }

  function captureLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage({ type: "error", text: locale === "mk" ? "Геолокацијата не е поддржана." : "Geolocation is not supported." });
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLat(pos.coords.latitude.toFixed(6));
        setGeoLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
        setGeoMessage({ type: "success", text: locale === "mk" ? "Локацијата е земена." : "Location captured." });
      },
      () => {
        setLocating(false);
        setGeoMessage({ type: "error", text: locale === "mk" ? "Не е дозволена геолокација." : "Location permission denied." });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-6">
        <h2 className="text-xl font-bold text-[#07172B] dark:text-white">
          {locale === "mk" ? "Профил на компанија" : "Company Profile"}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {locale === "mk" ? "Податоци што се печатат на платни списоци и извештаи." : "Details printed on payroll and reports."}
        </p>
        {profileMessage && (
          <div className="mt-4">
            <AlertBanner type={profileMessage.type} message={profileMessage.text} />
          </div>
        )}
        <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
          <label className={labelClass}>
            {locale === "mk" ? "Име на компанија *" : "Company name *"}
            <input name="name" required defaultValue={company.name} className={inputClass} />
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Правно име" : "Legal name"}
            <input name="legal_name" defaultValue={company.legal_name ?? ""} className={inputClass} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Даночен број" : "Tax ID"}
              <input name="tax_id" defaultValue={company.tax_id ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Телефон" : "Phone"}
              <input name="phone" defaultValue={company.phone ?? ""} className={inputClass} />
            </label>
          </div>
          <label className={labelClass}>
            {locale === "mk" ? "Адреса" : "Address"}
            <input name="address" defaultValue={company.address ?? ""} className={inputClass} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Е-пошта" : "Email"}
              <input name="email" type="email" defaultValue={company.email ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Веб-страница" : "Website"}
              <input name="website" defaultValue={company.website ?? ""} className={inputClass} />
            </label>
          </div>
          <Button type="submit" disabled={profileSaving}>
            {profileSaving ? (locale === "mk" ? "Се зачувува…" : "Saving…") : locale === "mk" ? "Зачувај профил" : "Save profile"}
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="text-xl font-bold text-[#07172B] dark:text-white">
          {locale === "mk" ? "GPS геолокациска заштита" : "GPS Geofence"}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {locale === "mk"
            ? "Кога е вклучено, работниците можат да clock-in/out само во зададениот радиус."
            : "When enabled, workers can clock in/out only inside the configured radius."}
        </p>
        {geoMessage && (
          <div className="mt-4">
            <AlertBanner type={geoMessage.type} message={geoMessage.text} />
          </div>
        )}
        <form onSubmit={handleGeofenceSubmit} className="mt-5 space-y-4">
          <label className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm font-semibold dark:border-slate-700">
            <input
              type="checkbox"
              checked={geoEnabled}
              onChange={(e) => setGeoEnabled(e.target.checked)}
              className="size-4 accent-[#28C5F5]"
            />
            {locale === "mk" ? "Вклучи геолокациска заштита" : "Enable geofence"}
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Географска ширина" : "Latitude"}
              <input
                value={geoLat}
                onChange={(e) => setGeoLat(e.target.value)}
                inputMode="decimal"
                placeholder="41.9973"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Географска должина" : "Longitude"}
              <input
                value={geoLng}
                onChange={(e) => setGeoLng(e.target.value)}
                inputMode="decimal"
                placeholder="21.4280"
                className={inputClass}
              />
            </label>
          </div>
          <label className={labelClass}>
            {locale === "mk" ? "Дозволен радиус (метри)" : "Allowed radius (meters)"}
            <input
              type="number"
              min={10}
              max={5000}
              value={geoRadius}
              onChange={(e) => setGeoRadius(Number(e.target.value))}
              className={inputClass}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" onClick={captureLocation} disabled={locating}>
              <MapPin size={16} />
              {locating ? (locale === "mk" ? "Се зема…" : "Capturing…") : locale === "mk" ? "Земи моментална локација" : "Use current location"}
            </Button>
            <Button type="submit" disabled={geoSaving}>
              {geoSaving ? (locale === "mk" ? "Се зачувува…" : "Saving…") : locale === "mk" ? "Зачувај GPS" : "Save GPS"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
