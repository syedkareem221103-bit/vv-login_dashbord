import {
  ACCESSIBILITY_NEEDS,
  PASSENGER_GENDERS,
  type AccessibilityNeed,
  type PassengerDetails,
} from "../../shared/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && values.some((candidate) => candidate === value);
}

export function parsePassengerDetails(value: unknown): PassengerDetails | null {
  if (!isRecord(value)) return null;

  const { name, age, gender, accessibilityNeeds, accessibilityNote } = value;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    typeof age !== "number" ||
    !Number.isInteger(age) ||
    age < 0 ||
    age > 120 ||
    !isOneOf(PASSENGER_GENDERS, gender) ||
    !Array.isArray(accessibilityNeeds) ||
    accessibilityNeeds.length > ACCESSIBILITY_NEEDS.length ||
    (accessibilityNote !== undefined &&
      (typeof accessibilityNote !== "string" || accessibilityNote.trim().length > 240))
  ) {
    return null;
  }

  const validatedNeeds: AccessibilityNeed[] = [];
  for (const need of accessibilityNeeds) {
    if (!isOneOf(ACCESSIBILITY_NEEDS, need) || validatedNeeds.includes(need)) return null;
    validatedNeeds.push(need);
  }

  return {
    name: name.trim(),
    age,
    gender,
    accessibilityNeeds: validatedNeeds,
    ...(typeof accessibilityNote === "string" && accessibilityNote.trim()
      ? { accessibilityNote: accessibilityNote.trim() }
      : {}),
  };
}
