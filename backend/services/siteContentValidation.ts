import type { SiteContent } from "../../shared/types";

function readText(value: unknown, maxLength: number, required = false): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length > maxLength || (required && !text)) return null;
  return text;
}

export function parseSiteContent(value: unknown): SiteContent | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;

  const aboutTitle = readText(body.aboutTitle, 80, true);
  const aboutIntro = readText(body.aboutIntro, 200, true);
  const aboutDescription = readText(body.aboutDescription, 1200, true);
  const contactMessage = readText(body.contactMessage, 240, true);
  const contactPhone = readText(body.contactPhone, 40);
  const contactEmail = readText(body.contactEmail, 254);
  const contactAddress = readText(body.contactAddress, 250);
  const contactHours = readText(body.contactHours, 120);
  const howToUse = Array.isArray(body.howToUse)
    ? body.howToUse.map((step) => readText(step, 240, true))
    : null;

  if (
    !aboutTitle ||
    !aboutIntro ||
    !aboutDescription ||
    !contactMessage ||
    contactPhone === null ||
    contactEmail === null ||
    contactAddress === null ||
    contactHours === null ||
    !howToUse ||
    howToUse.length < 1 ||
    howToUse.length > 8 ||
    howToUse.some((step) => step === null) ||
    (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))
  ) {
    return null;
  }

  const steps = howToUse.filter((step): step is string => step !== null);
  return {
    aboutTitle,
    aboutIntro,
    aboutDescription,
    contactMessage,
    contactPhone,
    contactEmail,
    contactAddress,
    contactHours,
    howToUse: steps,
  };
}
