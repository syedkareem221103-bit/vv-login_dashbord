import { describe, expect, it } from "bun:test";
import { parseSiteContent } from "../services/siteContentValidation";

const validSiteContent = {
  aboutTitle: " About Routezy ",
  aboutIntro: " Travel made easier ",
  aboutDescription: "Book and track your bus journey.",
  howToUse: ["Search for a route.", "Book your seat."],
  contactMessage: "Our support team can help.",
  contactPhone: "",
  contactEmail: "help@example.com",
  contactAddress: "",
  contactHours: "",
};

describe("site content validation", () => {
  it("trims valid text and accepts optional contact details", () => {
    expect(parseSiteContent(validSiteContent)).toEqual({
      ...validSiteContent,
      aboutTitle: "About Routezy",
      aboutIntro: "Travel made easier",
    });
  });

  it("rejects invalid email addresses and empty how-to steps", () => {
    expect(parseSiteContent({ ...validSiteContent, contactEmail: "not-an-email" })).toBeNull();
    expect(parseSiteContent({ ...validSiteContent, howToUse: [""] })).toBeNull();
  });

  it("rejects more than eight how-to steps", () => {
    expect(
      parseSiteContent({ ...validSiteContent, howToUse: Array(9).fill("Use Routezy.") })
    ).toBeNull();
  });
});
