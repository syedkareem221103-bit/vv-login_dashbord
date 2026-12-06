import { describe, expect, it } from "bun:test";
import { parsePassengerDetails } from "../services/passengerDetails";

describe("passenger details validation", () => {
  it("normalizes the lead passenger's name and optional accessibility note", () => {
    expect(
      parsePassengerDetails({
        name: "  Alex Rider ",
        age: 32,
        gender: "prefer_not_to_say",
        accessibilityNeeds: ["boarding_assistance"],
        accessibilityNote: "  Needs help with steps  ",
      })
    ).toEqual({
      name: "Alex Rider",
      age: 32,
      gender: "prefer_not_to_say",
      accessibilityNeeds: ["boarding_assistance"],
      accessibilityNote: "Needs help with steps",
    });
  });

  it("rejects non-integer or out-of-range ages, duplicate assistance choices, and oversized notes", () => {
    const base = {
      name: "Alex Rider",
      age: 32,
      gender: "woman",
      accessibilityNeeds: [],
    };

    expect(parsePassengerDetails({ ...base, age: 18.5 })).toBeNull();
    expect(parsePassengerDetails({ ...base, age: 121 })).toBeNull();
    expect(
      parsePassengerDetails({
        ...base,
        accessibilityNeeds: ["wheelchair_access", "wheelchair_access"],
      })
    ).toBeNull();
    expect(parsePassengerDetails({ ...base, accessibilityNote: "a".repeat(241) })).toBeNull();
  });
});
