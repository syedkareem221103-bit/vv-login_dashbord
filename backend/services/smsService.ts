import User from "../models/User";

let missingConfigurationWarningShown = false;

async function deliverSms(userId: string, title: string, message: string): Promise<void> {
  let recipient: { phoneNumber?: string; smsConsent?: boolean } | null;
  try {
    recipient = await User.findById(userId).select("phoneNumber smsConsent").lean().exec();
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Could not load SMS recipient (${errorName}).`);
    return;
  }

  if (!recipient?.phoneNumber || !recipient.smsConsent) return;

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!accountSid || !authToken || !fromNumber) {
    if (!missingConfigurationWarningShown) {
      console.warn(
        "SMS not sent: configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER."
      );
      missingConfigurationWarningShown = true;
    }
    return;
  }

  const body = new URLSearchParams({
    To: recipient.phoneNumber,
    From: fromNumber,
    Body: `${title}: ${message}`,
  });

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!response.ok) {
      console.error(`Twilio rejected an SMS notification with HTTP ${response.status}.`);
    }
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Twilio SMS delivery failed (${errorName}).`);
  }
}

export function sendSmsNotification(userId: string, title: string, message: string): void {
  void deliverSms(userId, title, message).catch((error: unknown) => {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`SMS notification handling failed (${errorName}).`);
  });
}
